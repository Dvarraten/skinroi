@echo off
rem Runs the CSFloat listing watch and starts it again a minute after a crash.
rem Opened by the autostart (npm run watch:autostart). Close the window to stop.
title CSFloat watch
cd /d "%~dp0"
:run
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON src/watch-main.js
if %errorlevel%==0 exit /b 0
echo Starting again in a minute...
timeout /t 60 /nobreak >nul
goto run
