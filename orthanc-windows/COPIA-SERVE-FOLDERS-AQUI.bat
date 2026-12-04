@echo off
chcp 65001 >nul
title Copiar serve-folders.json
echo.
echo Este programa cria o serve-folders.json
echo numa pasta que TU escolheres.
echo.
echo 1^) Vai aparecer uma janela para escolher pasta
echo 2^) Escolhe a pasta onde o Orthanc tem os .json
echo    ^(se nao souberes, corre primeiro PROCURA-CONFIG-ORTHANC.bat^)
echo.

set "TARGET="
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms; $f=New-Object System.Windows.Forms.FolderBrowserDialog; $f.Description='Escolhe a pasta de CONFIG do Orthanc (onde estao os .json)'; if($f.ShowDialog() -eq 'OK'){$f.SelectedPath}"`) do set "TARGET=%%I"

if "%TARGET%"=="" (
  echo Cancelado.
  pause
  exit /b 1
)

(
echo {
echo   "ServeFolders": {
echo     "/ams": "C:/Users/LENOVO/orthanc/AMS-VIEWER"
echo   }
echo }
) > "%TARGET%\serve-folders.json"

echo.
echo [OK] Criei:
echo %TARGET%\serve-folders.json
echo.
echo Agora:
echo  1^) Confirma que existe: C:\Users\LENOVO\orthanc\AMS-VIEWER\index.html
echo  2^) REINICIA o Orthanc
echo  3^) Abre: http://127.0.0.1:8042/ams/index.html
echo.
explorer "%TARGET%"
pause
