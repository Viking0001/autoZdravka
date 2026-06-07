# Jídelna Mobile App

Tato aplikace byla vytvořena pomocí Expo (React Native) a umožňuje plně automatizované objednávání obědů přímo z tvého mobilu.

## Jak aplikaci spustit na telefonu:

1. **V počítači:**
   - Otevři terminál v této složce (`mobilni_aplikace`).
   - Pokud chybí závislosti, spusť: `npm install`
   - Spusť příkaz: `npx expo start`
   - Na obrazovce se ti zobrazí velký QR kód.

2. **V mobilu:**
   - Nainstaluj si aplikaci **Expo Go** (z Google Play nebo App Store).
   - Otevři Expo Go a zvol **"Scan QR Code"**.
   - Namiř mobil na QR kód v počítači.

3. **Hotovo!** Aplikace se ti načte do mobilu.

## Funkce:
- **Automat**: Zde můžeš jedním tlačítkem spustit celý objednávací proces. Skript se přihlásí, stáhne jídelníček a podle tvé historie vybere ty nejlepší obědy.
- **Ignorované dny**: Přímo v aplikaci můžeš přidávat dny (např. "čtvrtek") nebo konkrétní data, která má automat přeskočit.
- **Historie**: Zde vidíš seznam všech jídel, která jsi kdy měl. Každé jídlo má svou "váhu" (skóre), kterou můžeš ručně měnit tlačítky `+` a `-`. Čím vyšší skóre, tím raději má automat toto jídlo vybírat.
- **Nezávislost**: Aplikace si vše pamatuje přímo v paměti tvého telefonu.

## Přihlašovací údaje

V repozitáři jsou jen výchozí placeholdery `username` a `password`. Skutečné údaje si nastav lokálně v aplikaci a neposílej je na GitHub.
