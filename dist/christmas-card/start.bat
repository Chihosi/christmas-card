@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Open "index.html"
if errorlevel 1 goto :fallback
goto :done

:fallback
echo.
echo PowerShell server did not start. Trying Python instead...
where python >nul 2>nul
if errorlevel 1 goto :nopython
start "" "http://127.0.0.1:8766/index.html"
python "%~dp0serve.py"
goto :done

:nopython
echo Python was not found. Please run serve.ps1 manually or install Python.

:done
pause
