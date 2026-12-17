@echo off
cd /d "%~dp0"
set "TEMP=%CD%\tmp"
set "TMP=%TEMP%"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Build.ps1"
if errorlevel 1 exit /b 1
