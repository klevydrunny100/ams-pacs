@echo off
title Instalar atalhos AMS PACS
set "DEST=%USERPROFILE%\Desktop"
if not exist "%DEST%" set "DEST=%USERPROFILE%\OneDrive\Ambiente de Trabalho"
if not exist "%DEST%" set "DEST=%USERPROFILE%\OneDrive\Desktop"

echo A copiar atalhos para: %DEST%
copy /Y "%~dp0Orthanc AMS.url" "%DEST%\Orthanc AMS.url" >nul
copy /Y "%~dp0AMS PACS Viewer.url" "%DEST%\AMS PACS Viewer.url" >nul
copy /Y "%~dp0AMS PACS Online.url" "%DEST%\AMS PACS Online.url" >nul
copy /Y "%~dp0ABRIR-TUDO.bat" "%DEST%\Abrir Orthanc + AMS.bat" >nul

echo.
echo Pronto. No Ambiente de Trabalho tens:
echo   - Orthanc AMS
echo   - AMS PACS Viewer
echo   - AMS PACS Online
echo   - Abrir Orthanc + AMS
echo.
echo Para instalar como APP do Chrome/Edge:
echo   1) Abre http://127.0.0.1:8042/ams/index.html
echo   2) Menu do browser (3 pontos) - Instalar aplicacao / Instalar AMS PACS
echo.
pause
