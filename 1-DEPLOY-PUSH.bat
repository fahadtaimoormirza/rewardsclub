@echo off
title RewardsClub - Push to GitHub
cd /d "G:\rewards club\deploy"

echo ============================================================
echo   REWARDSClub - GitHub Push Script
echo ============================================================
echo.
echo STEP 1: Check git is installed...
git --version >nul 2>&1
if errorlevel 1 (
  echo.
  echo [ERROR] Git is not installed on this PC.
  echo Download it from https://git-scm.com/downloads and install,
  echo then run this script again.
  pause
  exit /b 1
)
echo Git found: OK

echo.
echo STEP 2: Open https://github.com/new in your browser
echo   - Repository name:  rewardsclub
echo   - Private or Public: your choice
echo   - Do NOT tick "Add a README file" (leave it unchecked!)
echo   - Click "Create repository"
echo   - Copy the repo URL from the page, it looks like:
echo       https://github.com/YOURNAME/rewardsclub
echo.
set /p REPO_URL="Paste the GitHub repo URL here: "

echo.
echo STEP 3: Connecting to GitHub...
git remote remove origin 2>nul
git remote add origin %REPO_URL%

echo Pushing files (a browser window may open to log in to GitHub - just log in)...
git push -u origin master 2>&1
if not errorlevel 1 goto SUCCESS
git push -u origin main 2>&1
if not errorlevel 1 goto SUCCESS

echo If you ticked "Add a README file" when creating the repo, syncing now...
git pull --rebase --allow-unrelated-histories origin main 2>&1
git push -u origin main 2>&1
if not errorlevel 1 goto SUCCESS
git pull --rebase --allow-unrelated-histories origin master 2>&1
git push -u origin master 2>&1
if not errorlevel 1 goto SUCCESS

echo.
echo [FAILED] Push did not work. Check the error above.
echo Common fix: make sure you are logged into GitHub in the browser window
echo that opened, then run this script again (it will re-push).
pause
exit /b 1

:SUCCESS

echo.
echo ============================================================
echo   SUCCESS! All files are now on GitHub.
echo.
echo   NEXT STEP:
echo   1. Open https://render.com  -^> Sign up/login with GitHub
echo   2. Click "New" -^> "Blueprint"
echo   3. Select your "rewardsclub" repo
echo   4. Fill in ADMIN_EMAIL and ADMIN_PASSWORD when asked
echo   5. Click Apply/Deploy - your site goes live in ~5 min
echo   ============================================================
pause
