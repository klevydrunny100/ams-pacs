@echo off
title AMS PACS + Orthanc
echo A abrir Orthanc e AMS PACS...
start "" "http://127.0.0.1:8042/app/explorer.html"
timeout /t 1 /nobreak >nul
start "" "http://127.0.0.1:8042/ams/index.html"
echo.
echo Se nao abriu, confirma que o Orthanc esta a correr.
pause
