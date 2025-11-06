@echo off
echo Starting Zaika Restaurant Management System with Email Service...
echo.

echo Installing email server dependencies...
npm install express nodemailer cors

echo.
echo Starting email server...
start "Email Server" cmd /k "npm run server:start"

echo.
echo Waiting for email server to start...
timeout /t 3 /nobreak > nul

echo.
echo Starting the main application...
npm run dev

pause
