@echo off
title RewardsClub - Backend (your PC is the server)
cd /d "%~dp0backend"

echo ============================================================
echo   REWARDSClub backend - starting on your PC...
echo ============================================================
echo.
echo   - Backend will run at  http://localhost:4000
echo   - Admin auto-login:     admin@rewardsclub.com / admin123
echo   - Keep this window OPEN while the site should be live.
echo   - To make it public on the internet, run GO-LIVE.bat
echo   - To stop everything,    run STOP.bat
echo.
echo Press a key to start the backend...
pause
node server.js
