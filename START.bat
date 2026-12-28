@echo off
title LUXURY CARS - Demarrage
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch.ps1" -Action start %*
if errorlevel 1 (
  echo.
  pause
) else (
  timeout /t 4 >nul 2>&1
)
