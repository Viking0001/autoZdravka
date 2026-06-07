import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Alert
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Play, History, Calendar, Settings } from 'lucide-react-native';

import JidelnaService from './src/services/jidelna';
import AutomationService, { BACKGROUND_LOG_KEY } from './src/services/automation';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import AutomatTab from './src/components/AutomatTab';
import MenuTab from './src/components/MenuTab';
import HistoryTab from './src/components/HistoryTab';
import SettingsModal from './src/components/SettingsModal';
import Toast from './src/components/Toast';

const HISTORY_KEY = '@jidelna_history_v1';
const CREDENTIALS_KEY = '@jidelna_creds';
const IGNORE_KEY = '@jidelna_ignore';
const SETTINGS_KEY = '@jidelna_settings';
const BACKGROUND_ORDER_TASK = 'BACKGROUND_ORDER_TASK_V2';

// Define the background task outside the component
TaskManager.defineTask(BACKGROUND_ORDER_TASK, async () => {
  try {
    const settingsJson = await AsyncStorage.getItem(SETTINGS_KEY);
    const settings = settingsJson ? JSON.parse(settingsJson) : {};

    // In weekly mode, check the day
    if (settings.backgroundEnabled && settings.backgroundMode === 'weekly') {
      const today = new Date().getDay(); // 0 (Sun) to 6 (Sat)
      const targetDay = settings.backgroundDay || 1; // Default Monday
      if (today !== targetDay) {
        return BackgroundTask.BackgroundTaskResult.Success; // Skip but report success to not count as failure
      }
    }
    const success = await AutomationService.runAutoOrder((msg) => console.log('[BG]', msg), true);
    return success ? BackgroundTask.BackgroundTaskResult.Success : BackgroundTask.BackgroundTaskResult.Failed;
  } catch (err) {
    console.error('[BG ERROR]', err);
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export default function App() {
  const [history, setHistory] = useState({});
  const [ignoredDays, setIgnoredDays] = useState(['čtvrtek']);
  const [newIgnore, setNewIgnore] = useState('');
  const [autoRunOnLaunch, setAutoRunOnLaunch] = useState(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [backgroundMode, setBackgroundMode] = useState('weekly'); // 'daily', 'weekly'
  const [backgroundDay, setBackgroundDay] = useState(1); // 0 (Sun) to 6 (Sat)
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('auto'); // 'auto', 'history', 'menu'
  const [menuDays, setMenuDays] = useState([]);
  const [username, setUsername] = useState('username');
  const [password, setPassword] = useState('password');
  const [showSettings, setShowSettings] = useState(false);
  const [toast, setToast] = useState(null); // { msg, type: 'success' | 'error' }
  const [manualOrderStates, setManualOrderStates] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilter, setHistoryFilter] = useState('all'); // 'all', 'fav', 'banned'
  const [pendingScroll, setPendingScroll] = useState(null); // { date, mealName }
  const lastMenuFetch = useRef(0);
  const manualOrderQueue = useRef(Promise.resolve());

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    if (activeTab === 'history' && historyLoading) {
      const timer = setTimeout(() => setHistoryLoading(false), 80);
      return () => clearTimeout(timer);
    }
  }, [activeTab, historyLoading]);

  useEffect(() => {
    if (activeTab === 'menu') {
      const now = Date.now();
      if (now - lastMenuFetch.current > 60000) { // Refresh if last fetch > 1 min
        lastMenuFetch.current = now;
        fetchMenu(true); // Include login check
      }
    }
  }, [activeTab]);

  useEffect(() => {
    loadData().then(data => {
      if (data && data.autoRunOnLaunch) {
        runAutoOrder();
      }
    });
  }, []);

  const filteredHistory = useMemo(() => {
    if (activeTab !== 'history') return [];
    return Object.entries(history)
      .filter(([name, data]) => {
        const matchesSearch = name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesFilter =
          historyFilter === 'all' ||
          (historyFilter === 'fav' && data.isFavorite) ||
          (historyFilter === 'banned' && data.isBanned);
        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => b[1].count - a[1].count);
  }, [history, searchQuery, activeTab, historyFilter]);

  const loadData = async () => {
    try {
      let loadedSettings = { autoRun: false };
      const savedSettings = await AsyncStorage.getItem(SETTINGS_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        setAutoRunOnLaunch(parsed.autoRun);
        loadedSettings = parsed;
      }
      const savedHistory = await AsyncStorage.getItem(HISTORY_KEY);
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory);
        const normalized = {};
        Object.entries(parsed).forEach(([name, data]) => {
          const lower = name.toLowerCase();
          if (!normalized[lower]) {
            normalized[lower] = { count: 0, dates: [], autoDates: [], isBanned: data.isBanned || false, isFavorite: data.isFavorite || false };
          }
          normalized[lower].count += (data.count || 0);
          normalized[lower].dates = [...new Set([...(normalized[lower].dates || []), ...(data.dates || [])])];
          normalized[lower].autoDates = [...new Set([...(normalized[lower].autoDates || []), ...(data.autoDates || [])])];
          if (data.isBanned) normalized[lower].isBanned = true;
          if (data.isFavorite) normalized[lower].isFavorite = true;
        });
        setHistory(normalized);
      }

      const savedCreds = await AsyncStorage.getItem(CREDENTIALS_KEY);
      if (savedCreds) {
        const { u, p } = JSON.parse(savedCreds);
        setUsername(u || '');
        setPassword(p || '');
      }

      const savedIgnore = await AsyncStorage.getItem(IGNORE_KEY);
      if (savedIgnore) setIgnoredDays(JSON.parse(savedIgnore));

      // Handle background settings
      setBackgroundEnabled(loadedSettings.backgroundEnabled || false);
      setBackgroundMode(loadedSettings.backgroundMode || 'weekly');
      setBackgroundDay(loadedSettings.backgroundDay === undefined ? 1 : loadedSettings.backgroundDay);

      // Check for background logs
      const bgLogsRaw = await AsyncStorage.getItem(BACKGROUND_LOG_KEY);
      if (bgLogsRaw) {
        const bgLogs = JSON.parse(bgLogsRaw);
        setLogs(prev => [...bgLogs, ...prev].slice(0, 50));
        await AsyncStorage.removeItem(BACKGROUND_LOG_KEY);
      }

      return loadedSettings;
    } catch (e) {
      addLog('Chyba při načítání dat: ' + e.message);
    }
  };

  const saveData = async (newHistory, newSettings) => {
    try {
      if (newHistory) await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory));
      if (newSettings !== null) {
        const toSave = {
          autoRun: autoRunOnLaunch,
          backgroundEnabled,
          backgroundMode,
          backgroundDay,
          ...(newSettings || {})
        };
        await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(toSave));
      }
    } catch (e) {
      addLog('Chyba při ukládání: ' + e.message);
    }
  };

  const addLog = (msg, type = 'info', meta = null) => {
    setLogs(prev => [
      { id: Date.now().toString() + Math.random(), msg, type, time: new Date().toLocaleTimeString(), meta },
      ...prev
    ].slice(0, 50));
  };

  const registerBackgroundTasks = async () => {
    try {
      await BackgroundTask.registerTaskAsync(BACKGROUND_ORDER_TASK, {});
      console.log('Background task registered');
    } catch (err) {
      console.log('Task registration failed:', err);
    }
  };

  const unregisterBackgroundTasks = async () => {
    try {
      if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_ORDER_TASK)) {
        await BackgroundTask.unregisterTaskAsync(BACKGROUND_ORDER_TASK);
      }
    } catch (err) {
      console.log('Task unregistration failed:', err);
    }
  };

  useEffect(() => {
    if (backgroundEnabled) {
      registerBackgroundTasks();
    } else {
      unregisterBackgroundTasks();
    }
  }, [backgroundEnabled]);

  const navigateToMeal = useCallback((date, mealName) => {
    setActiveTab('menu');
    setPendingScroll({ date, mealName });
    // Always force refresh when jumping from logs
    lastMenuFetch.current = Date.now();
    fetchMenu();
    // Reset after some time to allow for multiple navigations to same jidlo
    setTimeout(() => setPendingScroll(null), 2000);
  }, []);

  const toggleDateIgnore = async (date) => {
    const isIgnoring = ignoredDays.includes(date);
    const newIgnore = isIgnoring
      ? ignoredDays.filter(d => d !== date)
      : [...ignoredDays, date];
    setIgnoredDays(newIgnore);
    await AsyncStorage.setItem(IGNORE_KEY, JSON.stringify(newIgnore));
    setToast({ msg: isIgnoring ? `Den ${date} bude automat sledovat` : `Den ${date} bude automat ignorovat`, type: 'info' });
  };

  const getShortName = useCallback((mealText) => {
    const parts = mealText.split(',');
    const name = parts.length > 1 ? parts[1].trim() : mealText.trim();
    return name.toLowerCase();
  }, []);

  const applyStoredOrderFallback = useCallback((days) => {
    return days.map(day => {
      if (day.meals.some(meal => meal.status === 'ordered')) {
        return day;
      }

      const hasEnabledMeal = day.meals.some(meal => meal.status === 'enabled');
      const hasDisabledMeal = day.meals.some(meal => meal.status === 'disabled');

      // Only trust local history when the day is effectively closed and the server
      // no longer exposes which variant had been selected.
      if (hasEnabledMeal || !hasDisabledMeal) {
        return day;
      }

      const matchedMeal = day.meals.find(meal => {
        const shortName = getShortName(meal.mealText);
        const mealHistory = history[shortName];
        if (!mealHistory) {
          return false;
        }

        const allDates = [...(mealHistory.dates || []), ...(mealHistory.autoDates || [])];
        return allDates.includes(day.date);
      });

      if (!matchedMeal) {
        return day;
      }

      return {
        ...day,
        meals: day.meals.map(meal => ({
          ...meal,
          status: meal.mealText === matchedMeal.mealText ? 'ordered' : meal.status
        }))
      };
    });
  }, [getShortName, history]);

  const fetchMenu = async (forceLogin = false) => {
    if (loading) return;
    setLoading(true);
    try {
      if (forceLogin) {
        const { reused } = await JidelnaService.login(username, password);
        if (!reused) addLog('Přihlašování...', 'info');
      }
      const days = await JidelnaService.fetchMenu();
      const enrichedDays = applyStoredOrderFallback(days);
      setMenuDays(enrichedDays);
      return enrichedDays;
    } catch (e) {
      addLog('Chyba při načítání jídelníčku: ' + e.message, 'error');
      return [];
    } finally {
      // Tiny delay to let the UI start rendering before hiding loader
      setTimeout(() => setLoading(false), 200);
    }
  };

  const runAutoOrder = async () => {
    setLoading(true);
    try {
      await AsyncStorage.setItem(CREDENTIALS_KEY, JSON.stringify({ u: username, p: password }));
      const success = await AutomationService.runAutoOrder(addLog);
      if (success) {
        await loadData();
        await fetchMenu();
      }
    } catch (e) {
      addLog('KRITICKÁ CHYBA: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateScore = useCallback((mealName, delta) => {
    setHistory(prev => {
      const next = { ...prev };
      if (next[mealName]) {
        next[mealName].count = Math.max(0, next[mealName].count + delta);
        saveData(next, null);
      }
      return next;
    });
  }, []);

  const deleteMeal = useCallback((mealName) => {
    setHistory(prev => {
      const next = { ...prev };
      delete next[mealName];
      saveData(next, null);
      return next;
    });
  }, []);

  const toggleBan = useCallback((mealName) => {
    setHistory(prev => {
      const next = { ...prev };
      if (next[mealName]) {
        next[mealName].isBanned = !next[mealName].isBanned;
        saveData(next, null);
      }
      return next;
    });
  }, []);

  const toggleFavorite = useCallback((mealName) => {
    setHistory(prev => {
      const next = { ...prev };
      if (next[mealName]) {
        next[mealName].isFavorite = !next[mealName].isFavorite;
        saveData(next, null);
      }
      return next;
    });
  }, []);

  const addIgnore = () => {
    if (!newIgnore.trim()) return;
    const updated = [...ignoredDays, newIgnore.trim()];
    setIgnoredDays(updated);
    setNewIgnore('');
    saveData(null, updated);
  };

  const removeIgnore = (val) => {
    const updated = ignoredDays.filter(x => x !== val);
    setIgnoredDays(updated);
    saveData(null, updated);
  };

  const toggleAutoRun = () => {
    const updated = !autoRunOnLaunch;
    setAutoRunOnLaunch(updated);
    saveData(null, { autoRun: updated });
  };

  const fetchMenuOnly = async () => {
    return fetchMenu(true);
  };

  const pendingOrdersCount = useRef(0);

  const manualOrder = useCallback(async (date, meal) => {
    let actionToPerform = 'order';
    setMenuDays(prevMenu => {
      const day = prevMenu.find(d => d.date === date);
      const m = day?.meals.find(x => x.mealText === meal.mealText);
      const isOrdered = m?.status === 'ordered';
      actionToPerform = isOrdered ? 'cancel' : 'order';
      return prevMenu.map(d => {
        if (d.date === date) {
          return {
            ...d,
            meals: d.meals.map(mm => {
              if (mm.mealText === meal.mealText) return { ...mm, status: isOrdered ? 'enabled' : 'ordered' };
              if (!isOrdered && mm.status === 'ordered') return { ...mm, status: 'enabled' };
              return mm;
            })
          };
        }
        return d;
      });
    });

    const isCancel = actionToPerform === 'cancel';
    setToast({ msg: isCancel ? 'Ruším...' : 'Objednávám...', type: 'info' });

    pendingOrdersCount.current++;
    try {
      const success = await JidelnaService.order(date, meal.orderUrl);

      if (success) {
        setToast({ msg: isCancel ? 'Odobjednáno!' : 'Úspěšně objednáno!', type: 'success' });

        if (!isCancel) {
          const shortName = getShortName(meal.mealText);
          setHistory(prev => {
            const next = { ...prev };
            const lowerName = shortName.toLowerCase();
            if (!next[lowerName]) {
              next[lowerName] = { count: 0, dates: [], autoDates: [], isBanned: false };
            }
            if (!next[lowerName].dates.includes(date) && !next[lowerName].autoDates?.includes(date)) {
              next[lowerName].count += 1;
              next[lowerName].dates.push(date);
              AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(e =>
                console.error('Failed to save manual preference:', e)
              );
            }
            return next;
          });
        }
      } else {
        setToast({ msg: 'Chyba při komunikaci!', type: 'error' });
      }
    } catch (e) {
      setToast({ msg: 'Kritická chyba!', type: 'error' });
    } finally {
      pendingOrdersCount.current--;
      // If no more orders are pending in this burst, refresh the menu once
      if (pendingOrdersCount.current === 0) {
        fetchMenu();
      }
    }
  }, [getShortName, menuDays]);

  const manualOrderQueued = useCallback((date, meal) => {
    const visibleDay = menuDays.find(d => d.date === date);
    const visibleOrderedMeal = visibleDay?.meals.find(candidate => candidate.status === 'ordered');

    setManualOrderStates(prev => ({
      ...prev,
      [date]: {
        phase: pendingOrdersCount.current > 0 ? 'queued' : 'syncing',
        targetMealText: meal.mealText,
        targetLabel: meal.label,
        sourceMealText: visibleOrderedMeal?.mealText || null,
        sourceLabel: visibleOrderedMeal?.label || null,
      }
    }));

    const queueTask = async () => {
      const shortName = getShortName(meal.mealText);
      const normalizedTarget = shortName.toLowerCase();

      pendingOrdersCount.current++;
      setToast({ msg: 'Nacitam aktualni stav...', type: 'info' });

      try {
        const latestDays = applyStoredOrderFallback(await JidelnaService.fetchMenu());
        setMenuDays(latestDays);

        const latestDay = latestDays.find(d => d.date === date);
        const latestOrderedMeal = latestDay?.meals.find(candidate => candidate.status === 'ordered');
        const latestMeal = latestDay?.meals.find(candidate => {
          const candidateName = getShortName(candidate.mealText).toLowerCase();
          return candidate.mealText === meal.mealText || candidateName === normalizedTarget;
        });

        setManualOrderStates(prev => ({
          ...prev,
          [date]: {
            phase: 'submitting',
            targetMealText: latestMeal?.mealText || meal.mealText,
            targetLabel: latestMeal?.label || meal.label,
            sourceMealText: latestOrderedMeal?.mealText || null,
            sourceLabel: latestOrderedMeal?.label || null,
          }
        }));

        if (!latestDay || !latestMeal || !latestMeal.orderUrl) {
          setToast({ msg: 'Nepodarilo se nacist aktualni stav jidla.', type: 'error' });
          return;
        }

        if (latestMeal.status !== 'enabled' && latestMeal.status !== 'ordered') {
          setToast({ msg: 'Jidlo ted nejde zmenit.', type: 'error' });
          return;
        }

        const isCancel = latestMeal.status === 'ordered';
        setToast({ msg: isCancel ? 'Rusim...' : 'Objednavam...', type: 'info' });

        const requestAccepted = await JidelnaService.order(date, latestMeal.orderUrl);
        setManualOrderStates(prev => ({
          ...prev,
          [date]: {
            phase: 'verifying',
            targetMealText: latestMeal.mealText,
            targetLabel: latestMeal.label,
            sourceMealText: latestOrderedMeal?.mealText || null,
            sourceLabel: latestOrderedMeal?.label || null,
          }
        }));

        const verifiedDays = applyStoredOrderFallback(await JidelnaService.fetchMenu());
        setMenuDays(verifiedDays);

        const verifiedDay = verifiedDays.find(d => d.date === date);
        const verifiedMeal = verifiedDay?.meals.find(candidate => {
          const candidateName = getShortName(candidate.mealText).toLowerCase();
          return candidate.mealText === latestMeal.mealText || candidateName === normalizedTarget;
        });

        const verified = Boolean(
          requestAccepted &&
          verifiedMeal &&
          (isCancel ? verifiedMeal.status !== 'ordered' : verifiedMeal.status === 'ordered')
        );

        if (!verified) {
          setToast({ msg: 'Server zmenu nepotvrdil.', type: 'error' });
          return;
        }

        setToast({ msg: isCancel ? 'Odobjednano!' : 'Uspesne objednano!', type: 'success' });

        if (!isCancel) {
          setHistory(prev => {
            const next = { ...prev };
            if (!next[normalizedTarget]) {
              next[normalizedTarget] = { count: 0, dates: [], autoDates: [], isBanned: false };
            }
            if (!next[normalizedTarget].dates.includes(date) && !next[normalizedTarget].autoDates?.includes(date)) {
              next[normalizedTarget].count += 1;
              next[normalizedTarget].dates.push(date);
              AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(e =>
                console.error('Failed to save manual preference:', e)
              );
            }
            return next;
          });
        }
      } catch (e) {
        setToast({ msg: 'Kriticka chyba!', type: 'error' });
      } finally {
        pendingOrdersCount.current--;
        setManualOrderStates(prev => {
          const next = { ...prev };
          delete next[date];
          return next;
        });
      }
    };

    if (pendingOrdersCount.current > 0) {
      setToast({ msg: `Pridano do fronty (${pendingOrdersCount.current + 1})`, type: 'info' });
    }

    const queuedTask = manualOrderQueue.current.catch(() => { }).then(queueTask);
    manualOrderQueue.current = queuedTask.catch(() => { });
    return queuedTask;
  }, [applyStoredOrderFallback, getShortName, menuDays]);

  const clearAllHistory = () => {
    Alert.alert(
      "Smazat historii", "Opravdu chcete smazat celou historii objednávek?",
      [
        { text: "Zrušit", style: "cancel" },
        {
          text: "Smazat vše", style: "destructive",
          onPress: async () => {
            setHistory({});
            await AsyncStorage.removeItem(HISTORY_KEY);
            addLog("Historie smazána.", "info");
            setToast({ msg: "Smazáno!", type: "success" });
          }
        }
      ]
    );
  };

  const syncHistory = async () => {
    setLoading(true);
    addLog('Spouštím synchronizaci historie...', 'info');
    try {
      const { reused } = await JidelnaService.login(username, password);
      if (!reused) addLog('Přihlašování...', 'info');

      // Determine start date for faster sync (incremental)
      let startDate = '01.01.2023';
      const allHistoryDates = Object.values(history).flatMap(h => [...(h.dates || []), ...(h.autoDates || [])]);
      if (allHistoryDates.length > 0) {
        // Find most recent date manually (DD.MM.YYYY)
        startDate = allHistoryDates.reduce((max, curr) => {
          const [d1, m1, y1] = max.split('.').map(Number);
          const [d2, m2, y2] = curr.split('.').map(Number);
          const date1 = new Date(y1, m1 - 1, d1);
          const date2 = new Date(y2, m2 - 1, d2);
          return date2 > date1 ? curr : max;
        }, allHistoryDates[0]);
      }

      addLog(`Synchronizuji od: ${startDate}`, 'info');
      const pastOrders = await JidelnaService.fetchHistory(startDate);
      addLog(`Staženo ${pastOrders.length} záznamů z webu.`, 'info');

      let currentHistory = { ...history };
      let newCount = 0;
      pastOrders.forEach(order => {
        const name = order.jidlo.toLowerCase().trim();
        if (!currentHistory[name]) currentHistory[name] = { count: 0, dates: [], autoDates: [], isBanned: false };
        const allDates = [...(currentHistory[name].dates || []), ...(currentHistory[name].autoDates || [])];
        if (!allDates.includes(order.datum)) {
          currentHistory[name].dates.push(order.datum);
          currentHistory[name].count += 1;
          newCount++;
        }
      });
      if (newCount > 0) {
        // Final normalization to merge any remaining duplicates
        const mergedHistory = {};
        Object.entries(currentHistory).forEach(([name, data]) => {
          const lower = name.toLowerCase().trim();
          if (!mergedHistory[lower]) mergedHistory[lower] = { count: 0, dates: [], autoDates: [], isBanned: data.isBanned || false };
          mergedHistory[lower].count += (data.count || 0);
          mergedHistory[lower].dates = [...new Set([...(mergedHistory[lower].dates || []), ...(data.dates || [])])];
          mergedHistory[lower].autoDates = [...new Set([...(mergedHistory[lower].autoDates || []), ...(data.autoDates || [])])];
          if (data.isBanned) mergedHistory[lower].isBanned = true;
        });

        setHistory(mergedHistory);
        await saveData(mergedHistory);
        addLog(`Synchronizace hotova. Přidáno ${newCount} nových jídel.`, 'success');
      } else {
        addLog('Historie je již aktuální.', 'info');
      }
    } catch (e) {
      addLog('Chyba synchronizace: ' + e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Toast toast={toast} />

        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Moje Jídelna</Text>
            <Text style={styles.subtitle}>Automatizace obědů</Text>
          </View>
          <TouchableOpacity style={styles.settingsBtn} onPress={() => setShowSettings(true)}>
            <Settings size={28} color="#fff" />
          </TouchableOpacity>
        </View>

        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'auto' && styles.activeTab]}
            onPress={() => setActiveTab('auto')}
          >
            <Play size={20} color={activeTab === 'auto' ? '#fff' : '#888'} />
            <Text style={[styles.tabText, activeTab === 'auto' && styles.activeTabText]}>Automat</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'menu' && styles.activeTab]}
            onPress={() => setActiveTab('menu')}
          >
            <Calendar size={20} color={activeTab === 'menu' ? '#fff' : '#888'} />
            <Text style={[styles.tabText, activeTab === 'menu' && styles.activeTabText]}>Jídelníček</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'history' && styles.activeTab]}
            onPress={() => { setHistoryLoading(true); setActiveTab('history'); }}
          >
            <History size={20} color={activeTab === 'history' ? '#fff' : '#888'} />
            <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>Historie</Text>
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.content}>
          {activeTab === 'auto' ? (
            <AutomatTab
              loading={loading}
              runAutoOrder={runAutoOrder}
              logs={logs}
              setLogs={setLogs}
              navigateToMeal={navigateToMeal}
            />
          ) : activeTab === 'menu' ? (
            <MenuTab
              loading={loading}
              menuDays={menuDays}
              refreshMenu={fetchMenuOnly}
              getShortName={getShortName}
              manualOrder={manualOrderQueued}
              manualOrderStates={manualOrderStates}
              history={history}
              pendingScroll={pendingScroll}
              setPendingScroll={setPendingScroll}
              ignoredDays={ignoredDays}
              toggleDateIgnore={toggleDateIgnore}
            />
          ) : (
            <HistoryTab
              historyLoading={historyLoading}
              filteredHistory={filteredHistory}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              historyFilter={historyFilter}
              setHistoryFilter={setHistoryFilter}
              updateScore={updateScore}
              toggleBan={toggleBan}
              toggleFavorite={toggleFavorite}
              deleteMeal={deleteMeal}
            />
          )}
        </KeyboardAvoidingView>

        <SettingsModal
          showSettings={showSettings}
          setShowSettings={setShowSettings}
          username={username}
          setUsername={setUsername}
          password={password}
          setPassword={setPassword}
          loading={loading}
          syncHistory={syncHistory}
          clearAllHistory={clearAllHistory}
          autoRunOnLaunch={autoRunOnLaunch}
          toggleAutoRun={toggleAutoRun}
          backgroundEnabled={backgroundEnabled}
          setBackgroundEnabled={setBackgroundEnabled}
          backgroundMode={backgroundMode}
          setBackgroundMode={setBackgroundMode}
          backgroundDay={backgroundDay}
          setBackgroundDay={setBackgroundDay}
          saveData={saveData}
          newIgnore={newIgnore}
          setNewIgnore={setNewIgnore}
          addIgnore={addIgnore}
          ignoredDays={ignoredDays}
          removeIgnore={removeIgnore}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  header: { padding: 20, backgroundColor: '#111', borderBottomWidth: 1, borderBottomColor: '#222', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  subtitle: { color: '#666', fontSize: 14 },
  settingsBtn: { padding: 5 },
  tabBar: { flexDirection: 'row', backgroundColor: '#111', padding: 8, gap: 8 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, gap: 8 },
  activeTab: { backgroundColor: '#222' },
  tabText: { color: '#888', fontWeight: 'bold', fontSize: 13 },
  activeTabText: { color: '#fff' },
  content: { flex: 1 },
});
