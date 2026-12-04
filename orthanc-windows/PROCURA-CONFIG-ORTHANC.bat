@echo off
chcp 65001 >nul
title Procurar config do Orthanc
cd /d "%~dp0"

echo.
echo ============================================
echo  PROCURA CONFIG ORTHANC
echo ============================================
echo.
echo Se esta janela abrir, esta OK.
echo Nao feches. Vai demorar um pouco...
echo.

set "OUT=%~dp0RESULTADO-CONFIG.txt"
set "ERR=%~dp0ERRO-CONFIG.txt"

echo A procurar... > "%OUT%"
echo Data: %DATE% %TIME% >> "%OUT%"
echo. >> "%OUT%"

echo [1/2] A procurar Orthanc.exe em C:\Users\LENOVO ...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { Get-ChildItem -Path 'C:\Users\LENOVO' -Filter 'Orthanc.exe' -Recurse -ErrorAction SilentlyContinue | ForEach-Object { 'EXE: ' + $_.FullName } | Out-File -FilePath '%OUT%' -Append -Encoding utf8; } catch { $_ | Out-File -FilePath '%ERR%' -Encoding utf8 }"

echo [2/2] A procurar ficheiros .json de config...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "try { Get-ChildItem -Path 'C:\Users\LENOVO' -Filter '*.json' -Recurse -ErrorAction SilentlyContinue | ForEach-Object { $c = ''; try { $c = Get-Content -LiteralPath $_.FullName -Raw -ErrorAction Stop } catch { return }; if ($c -match 'HttpPort|DicomPort|Plugins|ServeFolders') { Add-Content -Path '%OUT%' -Value (''); Add-Content -Path '%OUT%' -Value ('FICHEIRO: ' + $_.FullName); Add-Content -Path '%OUT%' -Value ('PASTA:    ' + $_.DirectoryName); } } } catch { $_ | Out-File -FilePath '%ERR%' -Encoding utf8 }"

echo. >> "%OUT%"
echo FIM DA PROCURA >> "%OUT%"

echo.
echo Terminei.
echo Resultado guardado em:
echo %OUT%
echo.

if exist "%OUT%" (
  notepad "%OUT%"
) else (
  echo Nao consegui criar o ficheiro de resultado.
)

echo.
echo A janela vai ficar aberta.
echo Copia o texto do Bloco de Notas e manda-me as linhas PASTA:
echo.
pause
exit /b 0
