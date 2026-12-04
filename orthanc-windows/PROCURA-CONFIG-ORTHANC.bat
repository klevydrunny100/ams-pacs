@echo off
cd /d "%~dp0"
echo A correr... se fechar sozinho, usa o Bloco de Notas (SEM-BAT).
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0PROCURA-CONFIG.ps1"
echo.
echo Se chegaste aqui, correu.
pause
