@echo off
cd /d "%~dp0"
where git >nul 2>nul
if errorlevel 1 (
  echo Git is required. Install Git for Windows first.
  pause
  exit /b 1
)
echo.
echo Create an EMPTY repository on GitHub first (do not add a README or .gitignore).
echo Example: https://github.com/USERNAME/twin-city-online.git
echo.
set /p REMOTE_URL=Paste your GitHub repository URL: 
if "%REMOTE_URL%"=="" (
  echo No repository URL entered.
  pause
  exit /b 1
)
if not exist .git git init
git branch -M main
git add .
git commit -m "Initial TWIN CITY Online build"
git remote get-url origin >nul 2>nul
if errorlevel 1 (
  git remote add origin "%REMOTE_URL%"
) else (
  git remote set-url origin "%REMOTE_URL%"
)
git push -u origin main
if errorlevel 1 (
  echo Push failed. Check the repository URL and GitHub sign-in.
) else (
  echo Project pushed to GitHub.
)
pause
