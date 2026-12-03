@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
    python scripts\open_demo.py %*
) else (
    py -3 scripts\open_demo.py %*
)
if errorlevel 1 pause
