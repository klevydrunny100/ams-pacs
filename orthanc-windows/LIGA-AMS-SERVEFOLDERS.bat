@echo off
chcp 65001 >nul
title AMS PACS — ligar ServeFolders /ams
echo.
echo ============================================
echo  AMS PACS + Orthanc (ServeFolders /ams)
echo ============================================
echo.
echo A UI /app/ esta DENTRO do Orthanc.exe.
echo Por isso so o caminho /ams/ (ServeFolders) funciona.
echo.

set "ROOT=C:\Users\LENOVO\orthanc"
set "VIEW=%ROOT%\AMS-VIEWER"
set "CFG=%ROOT%\ams-config"

if not exist "%VIEW%\index.html" (
  echo [!] Falta: %VIEW%\index.html
  echo     Extrai AMS-VIEWER.zip para %VIEW%\
  echo.
  explorer "%ROOT%"
  pause
  exit /b 1
)

if not exist "%CFG%" mkdir "%CFG%"
(
echo {
echo   "ServeFolders": {
echo     "/ams": "C:/Users/LENOVO/orthanc/AMS-VIEWER"
echo   }
echo }
) > "%CFG%\serve-folders.json"

echo [OK] Viewer: %VIEW%\index.html
echo [OK] Config: %CFG%\serve-folders.json
echo.
echo PROXIMO:
echo  1^) Copia serve-folders.json para a pasta de CONFIG do Orthanc
echo     ^(a pasta com os outros .json que o Orthanc.exe carrega^)
echo  2^) Confirma ServeFolders.dll nos Plugins
echo  3^) REINICIA o Orthanc
echo  4^) Abre: http://127.0.0.1:8042/ams/index.html
echo.
explorer "%CFG%"
start "" "http://127.0.0.1:8042/plugins"
echo.
pause
