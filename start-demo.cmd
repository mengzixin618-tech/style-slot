@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
    python frontend\serve.py --demo --open
) else (
    py -3 frontend\serve.py --demo --open
)
if errorlevel 1 pause
