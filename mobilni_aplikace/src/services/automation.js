import AsyncStorage from '@react-native-async-storage/async-storage';
import JidelnaService from './jidelna';

const HISTORY_KEY = '@jidelna_history_v1';
const CREDENTIALS_KEY = '@jidelna_creds';
const IGNORE_KEY = '@jidelna_ignore';
const SETTINGS_KEY = '@jidelna_settings';
export const BACKGROUND_LOG_KEY = '@jidelna_bg_logs';

const getShortName = (mealText) => {
  const parts = mealText.split(',');
  const name = parts.length > 1 ? parts[1].trim() : mealText.trim();
  return name.toLowerCase();
};

class AutomationService {
  async runAutoOrder(onLog = () => {}, isBackground = false) {
    const localBgLogs = [];
    const wrapLog = (msg, type = 'info', meta = null) => {
      onLog(msg, type, meta);
      if (isBackground) {
        localBgLogs.push({ 
          id: Date.now().toString() + Math.random(), 
          msg, 
          type, 
          time: new Date().toLocaleTimeString(), 
          meta 
        });
      }
    };

    try {
      wrapLog(isBackground ? '--- Běh na pozadí ---' : '--- Nový běh (ruční) ---', 'header');
      
      const savedCreds = await AsyncStorage.getItem(CREDENTIALS_KEY);
      if (!savedCreds) {
        wrapLog('Chyba: Chybí přihlašovací údaje.', 'error');
        return false;
      }
      const { u, p } = JSON.parse(savedCreds);

      const savedIgnore = await AsyncStorage.getItem(IGNORE_KEY);
      const ignoredDays = savedIgnore ? JSON.parse(savedIgnore) : [];

      const { reused } = await JidelnaService.login(u, p);
      if (!reused) wrapLog('Nové přihlášení...', 'info');

      const days = await JidelnaService.fetchMenu();
      wrapLog(`Staženo ${days.length} dnů jídelníčku.`, 'info');

      const savedHistory = await AsyncStorage.getItem(HISTORY_KEY);
      let currentHistory = savedHistory ? JSON.parse(savedHistory) : {};
      let updated = false;

      // 1. Update history with existing orders
      for (const day of days) {
        day.meals.forEach(m => {
          const name = getShortName(m.mealText);
          if (name.toUpperCase().includes('NEVAŘÍ SE')) return;
          if (!currentHistory[name]) {
            currentHistory[name] = { count: 0, dates: [], autoDates: [], isBanned: false };
            updated = true;
          }
        });

        const orderedMeal = day.meals.find(m => m.status === 'ordered');
        if (orderedMeal) {
          const shortName = getShortName(orderedMeal.mealText);
          if (shortName.toUpperCase().includes('NEVAŘÍ SE')) continue;
          if (!currentHistory[shortName].dates.includes(day.date) && !currentHistory[shortName].autoDates?.includes(day.date)) {
            currentHistory[shortName].dates.push(day.date);
            currentHistory[shortName].count += 1;
            updated = true;
          }
        }
      }

      // 2. Perform automated ordering
      for (const day of days) {
        const isOrdered = day.meals.some(m => m.status === 'ordered');
        const canOrder = day.meals.some(m => m.status === 'enabled');
        const allNevaří = day.meals.length > 0 && day.meals.every(m => m.mealText.toUpperCase().includes('NEVAŘÍ SE'));

        if (allNevaří) {
          wrapLog(`Den ${day.date} se nevaří.`, 'info', { date: day.date });
          continue;
        }

        if (!isOrdered && canOrder) {
          const dayLower = day.dayText.toLowerCase();
          const isIgnored = ignoredDays.some(id => dayLower.includes(id.toLowerCase()) || day.date === id);

          if (isIgnored) {
            wrapLog(`Den ${day.date} (${day.dayText}) ignorován.`, 'info', { date: day.date });
            continue;
          }

          wrapLog(`Hledám jídlo na ${day.date}...`, 'decision', { date: day.date });
          let bestMeal = null;
          let bestScore = -1;

          day.meals.forEach((m, idx) => {
            if (m.status !== 'enabled' || m.mealText.toUpperCase().includes('NEVAŘÍ SE')) return;
            const shortName = getShortName(m.mealText);
            if (currentHistory[shortName]?.isBanned) return;
            
            let score = currentHistory[shortName]?.count || 0;
            if (currentHistory[shortName]?.isFavorite) {
              score += 1000000;
            }

            if (score > bestScore) {
              bestScore = score;
              bestMeal = { ...m, shortName, index: idx + 1 };
            }
          });

          if (bestMeal) {
            wrapLog(`Rozhodnuto: ${bestMeal.index}. ${bestMeal.shortName} (${bestScore} bodů)`, 'decision', { 
              date: day.date, 
              mealName: bestMeal.shortName 
            });
            const success = await JidelnaService.order(day.date, bestMeal.orderUrl);
            if (success) {
              wrapLog(`Objednávka na ${day.date} [OK]`, 'success', { date: day.date, mealName: bestMeal.shortName });
              if (!currentHistory[bestMeal.shortName].autoDates) currentHistory[bestMeal.shortName].autoDates = [];
              currentHistory[bestMeal.shortName].autoDates.push(day.date);
              updated = true;
            } else {
              wrapLog(`Chyba při objednávce dne ${day.date}`, 'error', { date: day.date });
            }
          }
        }
      }

      if (updated) {
        await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(currentHistory));
      }

      wrapLog('Vše hotovo!', 'success');

      if (isBackground && localBgLogs.length > 0) {
        const existingRaw = await AsyncStorage.getItem(BACKGROUND_LOG_KEY);
        const existing = existingRaw ? JSON.parse(existingRaw) : [];
        const merged = [...localBgLogs, ...existing].slice(0, 50);
        await AsyncStorage.setItem(BACKGROUND_LOG_KEY, JSON.stringify(merged));
      }

      return true;
    } catch (e) {
      wrapLog('KRITICKÁ CHYBA: ' + e.message, 'error');
      return false;
    }
  }
}

export default new AutomationService();
