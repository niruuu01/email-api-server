@echo off
echo Starting Zaika Restaurant Management System with Email Support...
echo.

echo Building the application...
npm run build

echo.
echo Starting Electron application with email functionality...
npm run electron:dev

pause
