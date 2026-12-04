@echo off
rem Abre la app de PROFESOR INVENTOR en el navegador. Deja abierta la ventana negra mientras la uses.
title PROFESOR INVENTOR - app
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\servidor.ps1"
if errorlevel 1 pause
