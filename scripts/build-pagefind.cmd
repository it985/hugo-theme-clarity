@echo off
setlocal
cd /d "%~dp0.."
set "HUGO_CACHEDIR=%CD%\.hugo_cache"
echo Working dir: %CD%
call npm run build
if errorlevel 1 exit /b 1
if exist "public\pagefind\pagefind.js" if exist "public\_redirects" (
  echo DONE. public ready.
  exit /b 0
) else (
  echo ERROR: build outputs missing
  exit /b 1
)
