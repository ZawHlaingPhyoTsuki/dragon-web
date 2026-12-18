@echo off
cd /d "%~dp0"
if not exist ".\tmp" mkdir ".\tmp"
set "TEMP=%CD%\tmp"
set "TMP=%TEMP%"
if not exist ".\Kingdom.exe" (
    call ".\Build.cmd" || (pause & exit /b 1)
)
if not exist ".\data\Journey.wav" ".\Kingdom.exe" score
if not exist ".\data\Music.wav" ".\Kingdom.exe" score
start "" ".\Kingdom.exe"
