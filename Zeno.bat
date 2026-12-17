@echo off
cd /d %~dp0
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First run: installing. This can take several minutes...
  call npm install
)
if exist .data\needs-rebuild goto rebuild
if exist .next\BUILD_ID goto fast
:rebuild
del .data\needs-rebuild 2>nul
echo Building Zeno. This takes 1-3 minutes...
call npm run app
goto end
:fast
call npm run app:fast
:end
if errorlevel 1 pause
