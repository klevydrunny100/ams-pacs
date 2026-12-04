@echo off
chcp 65001 >nul
title AMS PACS - criar atalhos
setlocal

set "DESK=%USERPROFILE%\Desktop"
if not exist "%DESK%" set "DESK=%USERPROFILE%\OneDrive\Desktop"
if not exist "%DESK%" set "DESK=%USERPROFILE%\OneDrive\Ambiente de Trabalho"
if not exist "%DESK%" set "DESK=%USERPROFILE%\Ambiente de Trabalho"

if not exist "%DESK%" (
  echo Nao encontrei o Ambiente de Trabalho.
  echo Diz ao agente o caminho da tua area de trabalho.
  pause
  exit /b 1
)

echo A criar atalhos em:
echo %DESK%
echo.

> "%DESK%\Orthanc AMS.url" echo [InternetShortcut]
>>"%DESK%\Orthanc AMS.url" echo URL=http://127.0.0.1:8042/app/explorer.html

> "%DESK%\AMS PACS Viewer.url" echo [InternetShortcut]
>>"%DESK%\AMS PACS Viewer.url" echo URL=http://127.0.0.1:8042/ams/index.html

> "%DESK%\AMS PACS Online.url" echo [InternetShortcut]
>>"%DESK%\AMS PACS Online.url" echo URL=https://klevydrunny100.github.io/ams-pacs/

echo Pronto.
echo.
echo No Ambiente de Trabalho devem aparecer:
echo   Orthanc AMS
echo   AMS PACS Viewer
echo   AMS PACS Online
echo.
echo Se Orthanc nao estiver ligado, so o "AMS PACS Online" abre.
echo.
pause
