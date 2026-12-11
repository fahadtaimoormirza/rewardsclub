@echo off
title RewardsClub - System Check
echo ============================================================
echo   REWARDSClub - system check
echo   Yeh script koi cheez NAHI chala-ta, sirf batata hai.
echo ============================================================
echo.

echo --- 1. Node.js version ---
node -v 2>nul
if errorlevel 1 (
  echo [MISSING] Node.js is NOT installed.
  echo Download: https://nodejs.org  (LTS / big green button)
) else (
  echo Found. (v22 or higher is best; older versions use the JSON-file data store - still works)
)
echo.

echo --- 2. Internet check (for the GO-LIVE tunnel) ---
curl -sI --max-time 5 https://github.com >nul 2>&1
if errorlevel 1 (
  echo [WARN] github.com not reachable. GO-LIVE needs internet to download the tunnel tool once.
) else (
  echo Internet OK.
)
echo.

echo --- 3. Port 4000 free? ---
netstat -ano | findstr ":4000 " | findstr "LISTENING" >nul 2>&1
if errorlevel 1 (
  echo Port 4000 is free - good, the backend can start.
) else (
  echo [WARN] Something is already using port 4000.
  echo If it is a leftover RewardsClub backend, run STOP.bat first.
)
echo.

echo --- 4. Start the backend for 8 seconds to catch crashes ---
cd /d "%~dp0"
if exist "backend\server.js" (
  pushd backend
  del crashlog.txt >nul 2>&1
  start /b node server.js > crashlog.txt 2>&1
  timeout /t 8 /nobreak >nul
  rem stop the test backend
  for /f "tokens=2" %%P in ('wmic process where "name='node.exe' and CommandLine like '%%server.js%%'" get ProcessId /value 2^>nul ^| findstr ProcessId') do taskkill /F /PID %%P >nul 2>&1
  netstat -ano | findstr ":4000 " | findstr "LISTENING" >nul 2>&1
  if not errorlevel 1 (
    for /f "tokens=5" %%A in ('netstat -ano ^| findstr ":4000 " ^| findstr "LISTENING"') do taskkill /F /PID %%A >nul 2>&1
  )
  popd
) else (
  echo [ERROR] backend\server.js not found next to this script.
)
echo.
echo --- 5. What the backend said ---
type backend\crashlog.txt 2>nul
echo.
echo ============================================================
echo   Check done. Read the messages above.
echo   If you want help, send me a screenshot of THIS window.
echo ============================================================
pause
