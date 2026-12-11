@echo off
title RewardsClub - LIVE (keep this window open)
setlocal enabledelayedexpansion

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "CF=%ROOT%cloudflared.exe"

echo ============================================================
echo   REWARDSClub - one-click LIVE
echo   Keep this window open. Do not close it.
echo ============================================================
echo.

echo === 1/4 Cleaning up old processes ===
taskkill /F /IM cloudflared.exe >nul 2>&1
for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /F /PID %%A >nul 2>&1
echo     done.
echo.

echo === 2/4 Tunnel tool (one-time download ~40 MB) ===
if not exist "%CF%" (
  echo     downloading cloudflared.exe ...
  powershell -NoProfile -Command "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%CF%' -UseBasicParsing"
  if not exist "%CF%" (
    echo.
    echo [ERROR] Download failed. Do it manually:
    echo   1. Open:  https://github.com/cloudflare/cloudflared/releases/latest
    echo   2. Download "cloudflared-windows-amd64.exe"
    echo   3. Save it into your rewards club folder, rename it: cloudflared.exe
    echo   4. Run LIVE.bat again
    pause
    exit /b 1
  )
)
echo     starting tunnel in background...
start "RC-TUNNEL" /min "%CF%" tunnel --no-autople --no-autoupdate --url http://localhost:4000 2>nul
start "RC-TUNNEL" /min "%CF%" tunnel --no-autoupdate --url http://localhost:4000
echo     tunnel running (your public URL will open in a browser tab automatically).
echo.

echo === 3/4 Starting backend IN THIS WINDOW ===
echo     (backend errors will show right here - keep reading)
echo.
if not exist "%BACKEND%\server.js" (
  echo [ERROR] %BACKEND%\server.js not found - run STOP.bat and retry,
  echo or make sure the "backend" folder is next to this script.
  pause
  exit /b 1
)
cd /d "%BACKEND%"
node server.js

echo.
echo ============================================================
echo   Backend stopped / crashed. Read the messages above.
echo   If you see an error, screenshot THIS window and send it.
echo ============================================================
pause
