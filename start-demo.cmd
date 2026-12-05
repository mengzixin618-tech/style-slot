@echo off
setlocal
cd /d "%~dp0"
py -3 -V >nul 2>nul
if errorlevel 1 (
    if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" (
        "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe" scripts\open_demo.py %*
    ) else (
        python scripts\open_demo.py %*
    )
) else (
    py -3 scripts\open_demo.py %*
)
if errorlevel 1 pause
