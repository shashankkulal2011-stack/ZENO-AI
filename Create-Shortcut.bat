@echo off
cd /d %~dp0
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Make-Shortcut.ps1" -Root "%~dp0."
pause
