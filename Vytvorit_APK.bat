@echo off
setlocal
echo ==========================================
echo    PRIPRAVA SESTAVENI APLIKACE (APK)
echo ==========================================

cd mobilni_aplikace

REM Nastaveni pro build bez gitu
set EAS_NO_VCS=1

REM 1. Kontrola Node.js
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [CHYBA] Node.js neni nainstalovan! Stahnete si ho z https://nodejs.org/
    pause
    exit /b
)

REM 2. Kontrola EAS CLI
where eas >nul 2>nul
if %errorlevel% neq 0 (
    echo [INFO] Instaluji EAS CLI nastroj pro sestaveni...
    call npm install -g eas-cli
)

REM 3. Kontrola prihlaseni
echo [INFO] Kontroluji prihlaseni k Expo...
call eas whoami >nul 2>nul
if %errorlevel% neq 0 (
    echo [POZOR] Musis se nejdriv prihlasit ke svemu Expo uctu.
    echo Prosim, prihlas se v otevrenem prohlizeci.
    call eas login
)

REM 4. Spusteni buildu
echo ==========================================
echo    SPOUSTIM SESTAVENI NA SERVERU (APK)
echo ==========================================
echo To muze trvat 5-10 minut. Po dokonceni 
echo dostanes odkaz ke stazeni souboru .apk
echo.
echo [POZOR] Pokud se te to zepta na "Initialize EAS project" 
echo nebo "Create a new project", vzdy napis Y (ano) a zmackni Enter.
echo ==========================================

call eas build --platform android --profile preview

echo.
echo ==========================================
echo    HOTOVO! Sleduj odkaz vyse pro stazeni.
echo ==========================================
pause
