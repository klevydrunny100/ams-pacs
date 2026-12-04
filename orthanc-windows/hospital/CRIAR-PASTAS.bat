@echo off
mkdir "C:\AMS-PACS\db" 2>nul
mkdir "C:\AMS-PACS\Plugins" 2>nul
mkdir "C:\AMS-PACS\AMS-VIEWER" 2>nul
echo Pastas criadas:
echo   C:\AMS-PACS\db
echo   C:\AMS-PACS\Plugins
echo   C:\AMS-PACS\AMS-VIEWER
echo.
echo Agora copia orthanc.json, dicomweb.json e serve-folders.json
echo para C:\Program Files\Orthanc Server\Configuration\
pause
