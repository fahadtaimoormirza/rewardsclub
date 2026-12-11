@echo off
title RewardsClub - GO LIVE
cd /d "%~dp0"

echo ============================================================
echo   REWARDSClub - making your PC live on the internet (FREE)
echo ============================================================
echo.

REM ---- 1. is the backend running? ----
netstat -ano | findstr ":4000 " | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Backend is not running on port 4000.
  echo.
  echo Start it first:  double-click  START-BACKEND.bat
  echo (keep that window open too)
  echo.
  pause
  exit /b 1
)
echo OK - backend is running on port 4000.

REM ---- 2. download cloudflared (first time only) ----
if not exist "cloudflared.exe" (
  echo.
  echo Downloading the free tunnel tool "cloudflared" (one time, ~40 MB)...
  powershell -NoProfile -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%~dp0cloudflared.exe' -UseBasicParsing"
  if not exist "cloudflared.exe" (
    echo.
    echo [ERROR] Download failed. Check your internet connection.
    echo Manual download: https://github.com/cloudflare/cloudflared/releases/latest
    echo Save it here as cloudflared.exe
    pause
    exit /b 1
  )
)

REM ---- 3. open the public tunnel ----
echo.
echo ============================================================
echo   Opening PUBLIC link...
echo   Your live URL will appear in this window in ~10 seconds.
echo   A browser tab may also open automatically - the URL is
echo   there. That link works from ANY device in the world.
echo.
echo   Keep BOTH windows open:
echo     - START-BACKEND window  (the server)
echo     - this window            (the public link)
echo   To go offline: close both, or run STOP.bat
echo ============================================================
echo.
cloudflared.exe tunnel --no-autoupdate --url http://localhost:4000
echo.
echo Tunnel stopped. Run this script again to go live with a new link.
pause
