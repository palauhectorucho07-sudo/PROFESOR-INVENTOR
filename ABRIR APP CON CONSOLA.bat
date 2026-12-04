@echo off
rem Abre la app de PROFESOR INVENTOR con la pagina Consola ACTIVADA (ejecuta cualquier comando de PowerShell).
rem Usala solo si la necesitas: cada comando queda apuntado en %LOCALAPPDATA%\ProfesorInventor\consola.log
title PROFESOR INVENTOR - app (con consola)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0app\servidor.ps1" -Consola
if errorlevel 1 pause
