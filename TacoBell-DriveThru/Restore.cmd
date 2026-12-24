@echo off
powershell.exe -NoProfile -File "%~dp0Sign.ps1" -Action Restore
pause
