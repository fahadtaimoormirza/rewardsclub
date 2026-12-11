@echo off
title RewardsClub - Backend (keep this window open)
setlocal enabledelayedexpansion

REM ---- find the backend folder (next to this script, or under deploy) ----
set "BACKEND_DIR=%~dp0backend"
if not exist "%BACKEND_DIR%\server.js" set "BACKEND_DIR=%~dp0deploy\backend"
if not exist "%BACKEND_DIR%\server.js" (
  echo [ERROR] server.js not found.
  echo This script must sit in the folder that also has "backend" (or "deploy\backend").
  echo.
  pause
  exit /b 1
)
cd /d "%BACKEND_DIR%"
echo Using backend folder: %CD%

REM ---- check Node.js is installed ----
node -v >nul 2>&1
if errorlevel 1 (
  echo.
  echo [ERROR] Node.js is NOT installed on this PC.
  echo.
  echo 1. Download the FREE version:  https://nodejs.org
  echo    (big green button - LTS version)
  echo 2. Install it - just keep clicking Next
  echo 3. Close this window
  echo 4. Double-click START-BACKEND.bat again
  echo.
  pause
  exit /b 1
)

for /f "tokens=1 delims=v" %%V in ('node -v') do set "NODEV=%%V"
echo Node version: !NODEV!
if !NODEV! LSS 22 (
  echo.
  echo [ERROR] Node 22 or newer is required (you have !NODEV!).
  echo Update Node from https://nodejs.org , then run this script again.
  echo.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo   Starting RewardsClub backend...
echo   - Local site:   http://localhost:4000
echo   - Admin login:  admin@rewardsclub.com / admin123
echo   - KEEP THIS WINDOW OPEN while the site should be live
echo   - To go public on the internet: run GO-LIVE.bat
echo   - To stop: close this window or run STOP.bat
echo ============================================================
echo.
echo Starting now...
echo.

node server.js

echo.
echo ============================================================
echo   Backend stopped. If you saw an error above, read it
echo   (or tell me what it said). Then run this script again.
echo ============================================================
pause
