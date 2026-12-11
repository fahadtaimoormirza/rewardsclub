@echo off
title RewardsClub - Stop
echo Stopping RewardsClub (public link + backend)...

echo   - stopping tunnel...
taskkill /F /IM cloudflared.exe >nul 2>&1

echo   - stopping backend...
for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /F /PID %%A >nul 2>&1

echo   - closing backend window...
taskkill /F /FI "WINDOWTITLE eq RC-BACKEND*" >nul 2>&1

echo Done. The site is OFFLINE.
echo To go live again: double-click  LIVE.bat
pause
