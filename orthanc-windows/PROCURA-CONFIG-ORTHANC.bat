@echo off
chcp 65001 >nul
title Procurar config do Orthanc
echo.
echo A procurar Orthanc.exe e ficheiros de config...
echo (pode demorar 1-2 minutos)
echo.

set "OUT=%TEMP%\orthanc-config-achados.txt"
echo Resultados: > "%OUT%"
echo. >> "%OUT%"

echo === Orthanc.exe === >> "%OUT%"
for /r "C:\Users\LENOVO" %%i in (Orthanc.exe) do (
  echo %%i >> "%OUT%"
)
for /r "C:\Users\LENOVO" %%i in (orthanc.exe) do (
  echo %%i >> "%OUT%"
)

echo. >> "%OUT%"
echo === Pastas com .json perto do Orthanc === >> "%OUT%"

for /r "C:\Users\LENOVO" %%i in (*.json) do (
  findstr /i /c:"HttpPort" /c:"Plugins" /c:"DicomPort" /c:"ServeFolders" "%%i" >nul 2>&1
  if not errorlevel 1 (
    echo. >> "%OUT%"
    echo FICHEIRO: %%i >> "%OUT%"
    echo PASTA:    %%~dpi >> "%OUT%"
  )
)

echo.
echo Terminei. A abrir a lista...
echo.
notepad "%OUT%"
echo.
echo Na lista, a linha PASTA: e a pasta de config.
echo Copia para LA o ficheiro serve-folders.json
echo depois REINICIA o Orthanc.
echo.
pause
