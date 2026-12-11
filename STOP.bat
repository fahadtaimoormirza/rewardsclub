@echo off
title RewardsClub - Stop
echo Stopping RewardsClub (public link + backend)...
taskkill /F /IM cloudflared.exe >nul 2>&1
if not errorlevel 1 (echo   - tunnel stopped) else (echo   - tunnel was not running)
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)
echo   - backend stopped
echo.
echo Your public site is now OFFLINE.
echo To go live again:  START-BACKEND.bat  then  GO-LIVE.bat
pause
