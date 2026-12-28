@echo off
title LUXURY CARS - Arret
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\launch.ps1" -Action stop
timeout /t 4 >nul 2>&1
