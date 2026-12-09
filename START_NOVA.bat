@echo off
setlocal enableextensions
cd /d "%~dp0"

echo ============================================
echo   NOVA 2.0 - Web Application Launcher
echo ============================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 18+ is not installed or not in PATH.
  echo Download Node.js from https://nodejs.org/
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -v') do set NODE_MAJOR=%%v
set NODE_MAJOR=%NODE_MAJOR:v=%
if %NODE_MAJOR% LSS 18 (
  echo [ERROR] Node.js 18 or higher is required. Detected:
  node -v
  pause
  exit /b 1
)

if not exist "server\index.js" (
  echo [ERROR] server\index.js not found. Ensure you are running from NOVA_WEB_READY.
  pause
  exit /b 1
)

if not exist ".env" (
  if exist ".env.example" (
    copy ".env.example" ".env" >nul
    echo [INFO] Created .env from .env.example (starts in DEMO MODE / MOCK AI until AI_API_KEY is set).
  )
)

echo [INFO] Starting NOVA 2.0 server...
echo [INFO] Opening http://localhost:3000 in your default browser...
start "" "http://localhost:3000"
node server/index.js
pause
