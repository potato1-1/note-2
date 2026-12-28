@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Hay cai ban LTS tai https://nodejs.org roi bam dup lai file nay.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Dang cai thu vien lan dau, can co mang. Vui long doi...
  call npm install
)
call npm start
if errorlevel 1 pause
