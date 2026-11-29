@echo off
chcp 65001 >nul
echo ElSafeer store - first run installs and builds, then starts the server.
if not exist node_modules ( call npm install )
if not exist client\dist\index.html ( call npm run build )
echo.
echo Store:  http://localhost:3000
echo Admin:  http://localhost:3000/admin
call npm start
pause
