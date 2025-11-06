@echo off
echo.
echo ========================================
echo   ZAIKA RESTAURANT MANAGEMENT
echo   Desktop Application Builder
echo ========================================
echo.
echo Building desktop application with your project logo...
echo.

echo Building portable version...
npm run desktop:build

echo.
echo Building installer version...
npm run desktop:installer

echo.
echo ========================================
echo   BUILD COMPLETED SUCCESSFULLY!
echo ========================================
echo.
echo Your desktop applications are ready in the 'dist-electron' folder:
echo - Portable version: Zaika-Restaurant-Management-1.0.0-Portable.exe
echo - Installer version: Zaika-Restaurant-Management-1.0.0-x64.exe
echo.
echo Both applications use your project logo from img/app.png and img/icon.ico
echo.
pause
