@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 or later, then run this file again.
  pause
  exit /b 1
)
if not defined DRAWING_DATA_DIR set "DRAWING_DATA_DIR=%LOCALAPPDATA%\DrawingPsych\server-v3"
echo DrawingPsych: http://127.0.0.1:4317/admin
echo Keep this window open while using DrawingPsych. Press Ctrl+C to stop.
node server/start.mjs
if errorlevel 1 pause
