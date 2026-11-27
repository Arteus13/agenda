@echo off
title Agenda - Blue Rising - Compilation et Relance

echo ========================================================
echo  AGENDA - BLUE RISING
echo  1. Compilation du frontend React (Vite)...
echo ========================================================
cd /d "%~dp0frontend-react"
call npm.cmd run build
if %ERRORLEVEL% NEQ 0 (
    echo [ERREUR] Echec de la compilation React !
    exit /b %ERRORLEVEL%
)

echo.
echo ========================================================
echo  2. Fermeture de l'ancienne instance de l'Overlay...
echo ========================================================
taskkill /F /IM electron.exe 2>nul
ping 127.0.0.1 -n 2 >nul

echo.
echo ========================================================
echo  3. Demarrage de l'Overlay Electron...
echo ========================================================
set ELECTRON_RUN_AS_NODE=
cd /d "%~dp0electron-overlay"
start "" "lancer-overlay.vbs"

echo.
echo [SUCCES] Overlay relance avec les dernieres modifications !
echo Raccourci d'affichage : AltGr + =
ping 127.0.0.1 -n 2 >nul
