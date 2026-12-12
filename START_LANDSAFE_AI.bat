@echo off
setlocal enabledelayedexpansion
title LandSafe AI - B.Tech AIML Major Project Launcher
color 0B
cls

:: 1. Force working directory to the folder where this batch file lives
cd /d "%~dp0"

echo =====================================================================
echo           LANDSAFE AI - EARLY WARNING & MONITORING SYSTEM
echo       B.Tech AIML Major Project - North-Eastern Region (NER) India
echo       Lead Developer / Superadmin: adityacreative64@gmail.com
echo =====================================================================
echo.

:: 2. Search for Python in PATH and common installation directories
echo [1/4] Detecting Python environment on this laptop...
set "PY_CMD="

python --version >nul 2>&1
if !errorlevel! equ 0 (
    set "PY_CMD=python"
    goto :PYTHON_FOUND
)

py --version >nul 2>&1
if !errorlevel! equ 0 (
    set "PY_CMD=py"
    goto :PYTHON_FOUND
)

for /d %%P in ("%LOCALAPPDATA%\Programs\Python\Python3*") do (
    if exist "%%P\python.exe" (
        set "PY_CMD=%%P\python.exe"
        goto :PYTHON_FOUND
    )
)
for /d %%P in ("%ProgramFiles%\Python3*") do (
    if exist "%%P\python.exe" (
        set "PY_CMD=%%P\python.exe"
        goto :PYTHON_FOUND
    )
)
for /d %%P in ("C:\Python3*") do (
    if exist "%%P\python.exe" (
        set "PY_CMD=%%P\python.exe"
        goto :PYTHON_FOUND
    )
)

:PYTHON_NOT_FOUND
color 0C
echo.
echo =====================================================================
echo  [ERROR] PYTHON IS NOT INSTALLED OR NOT FOUND ON THIS LAPTOP!
echo =====================================================================
echo  Is laptop me Python install nahi hai ya PATH me add nahi hai!
echo.
echo  SOLUTIONS (समाधान):
echo  1. https://www.python.org/downloads/ par jayein aur Python download karein.
echo  2. Setup chalate waqt sabse niche ye checkbox jarur TICK karein:
echo     [X] "Add python.exe to PATH"
echo  3. Install hone ke baad is START_LANDSAFE_AI.bat ko dobara double-click karein!
echo =====================================================================
echo.
pause
exit /b 1

:PYTHON_FOUND
echo [OK] Python found: !PY_CMD!
!PY_CMD! --version

:: 3. Verify and install requirements
echo.
echo [2/4] Checking required libraries (Flask, scikit-learn, numpy, etc.)...
!PY_CMD! -c "import flask, sklearn, requests, PIL" >nul 2>&1
if !errorlevel! neq 0 (
    echo.
    echo Missing libraries detected. Installing required packages...
    echo (Internet connection required for first-time library download...)
    !PY_CMD! -m pip install -r requirements.txt
    if !errorlevel! neq 0 (
        color 0E
        echo.
        echo [NOTICE] If pip failed due to no internet, attempting to launch server anyway...
    )
) else (
    echo [OK] All required libraries are already installed!
)

:: 4. Start Server
echo.
echo [3/4] Starting LandSafe AI Flask Web Server...
echo ---------------------------------------------------------------------
echo  Local Server URL : http://127.0.0.1:5000
echo  Admin Login ID   : adityacreative64@gmail.com
echo  Admin Password   : aditya@9199
echo ---------------------------------------------------------------------
echo.
echo [4/4] Opening LandSafe AI in your default web browser...
start "" "http://127.0.0.1:5000"

echo.
echo =====================================================================
echo  Server is now RUNNING! Do NOT close this window during usage.
echo  (Is window ko band na karein jab tak project chalana ho)
echo =====================================================================
echo.
!PY_CMD! app.py

if !errorlevel! neq 0 (
    color 0C
    echo.
    echo =====================================================================
    echo  [SERVER ENCOUNTERED AN ISSUE]
    echo  Please check the error message above.
    echo =====================================================================
    pause
)
