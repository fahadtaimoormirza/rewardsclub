@echo off
title RewardsClub - LIVE (keep this window open)
setlocal enabledelayedexpansion

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"

echo ============================================================
echo   REWARDSClub - one-click LIVE
echo   This ONE window does everything. Keep it open.
echo ============================================================
echo.

echo === 1/5 Cleaning up old processes ===
taskkill /F /IM cloudflared.exe >nul 2>&1
for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /F /PID %%A >nul 2>&1
echo     done.
echo.

echo === 2/5 Starting backend (node server.js) ===
if not exist "%BACKEND%\server.js" (
  echo [ERROR] %BACKEND%\server.js not found.
  echo This script must sit in the same folder as "backend".
  pause
  exit /b 1
)
node -v >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not installed. Get it from https://nodejs.org (LTS)
  pause
  exit /b 1
)
cd /d "%BACKEND%"
start "RC-BACKEND" /min node server.js
echo     backend starting in a minimized window "RC-BACKEND"...
set "OK=0"
for /L %%i in (1,1,12) do (
  curl -s --max-time 2 http://localhost:4000/api/health >nul 2>&1
  if not errorlevel 1 set "OK=1"
)
if "%OK%"=="0" (
  echo [ERROR] Backend did not respond on port 4000.
  echo Open the minimized "RC-BACKEND" window - the error message
  echo is written there. Take a screenshot of THAT window and send it.
  pause
  exit /b 1
)
echo     backend OK  ->  http://localhost:4000
echo.

echo === 3/5 Tunnel tool (one-time download ~40 MB) ===
if not exist "%ROOT%cloudflared.exe" (
  echo     downloading cloudflared.exe ...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%ROOT%cloudflared.exe' -UseBasicParsing"
  if not exist "%ROOT%cloudflared.exe" (
    echo [ERROR] Download failed.
    echo Manual: https://github.com/cloudflare/cloudflared/releases/latest
    echo Download cloudflared-windows-amd64.exe and save it to: %ROOT%cloudflared.exe
    pause
    exit /b 1
  )
)
echo     cloudflared ready.
echo.

echo === 4/5 Opening PUBLIC link ===
echo     Your live URL appears in ~10 seconds, right below.
echo.
echo ------------------------------------------------------------
echo   KEEP THIS WINDOW OPEN - closing it takes the site offline.
echo   Admin:  URL/admin.html  login: admin@rewardsclub.com / admin123
echo   To stop the site:  run STOP.bat
echo ------------------------------------------------------------
echo.
"%ROOT%cloudflared.exe" tunnel --no-autoupdate --url http://localhost:4000

echo.
echo === 5/5 Tunnel stopped - site is OFFLINE again ===
echo To go live again: double-click LIVE.bat
pause
