@echo off
setlocal
rem ================================================================
rem  Parallelleben - Start unter Windows
rem  Doppelklick genuegt. Beenden mit Strg+C oder durch Schliessen des Fensters.
rem ================================================================
cd /d "%~dp0"
title Parallelleben

echo.
echo   Parallelleben wird vorbereitet ...
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [Fehler] Node.js wurde nicht gefunden.
  echo   Bitte installiere die aktuelle LTS-Version von https://nodejs.org
  echo   und starte diese Datei danach erneut.
  echo.
  pause
  exit /b 1
)

node scripts\check-setup.mjs
set SETUP_RESULT=%errorlevel%
if "%SETUP_RESULT%"=="1" (
  echo.
  pause
  exit /b 1
)
if "%SETUP_RESULT%"=="2" (
  echo   Abhaengigkeiten werden installiert. Das dauert beim ersten Mal einige Minuten ...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo   [Fehler] npm install ist fehlgeschlagen. Pruefe deine Internetverbindung und versuche es erneut.
    pause
    exit /b 1
  )
)

echo   Anwendung wird gebaut ...
call npm run sim:build --silent
if errorlevel 1 (
  echo.
  echo   [Fehler] Der Build ist fehlgeschlagen. Details stehen oben.
  pause
  exit /b 1
)

set APP_PORT=3010
if not "%PORT%"=="" set APP_PORT=%PORT%

echo.
echo   Parallelleben startet unter http://127.0.0.1:%APP_PORT%
echo   Der Browser oeffnet sich gleich automatisch. Zum Beenden: Strg+C
echo.
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start "" http://127.0.0.1:%APP_PORT%"
node scripts\sim-server.mjs
echo.
echo   Parallelleben wurde beendet.
pause
endlocal
