@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Hay cai ban LTS tai https://nodejs.org roi bam dup lai file nay.
  pause
  exit /b 1
)
echo Dang cai thu vien va dong goi, can co mang va mat vai phut...
call npm install
if errorlevel 1 goto fail
set CSC_IDENTITY_AUTO_DISCOVERY=false
call npm run dist
if errorlevel 1 goto fail
echo.
echo XONG! Bo cai dat: release\Potato-Note-Setup-1.0.0.exe
echo Ban chay truc tiep (khong can cai): release\win-unpacked\Potato Note.exe
start "" "%~dp0release"
pause
exit /b 0
:fail
echo.
echo Co loi xay ra. Neu thay "Cannot create symbolic link": bat Developer Mode trong Windows Settings (Privacy ^& security ^> For developers) hoac chuot phai file nay chon Run as administrator, roi chay lai.
pause
exit /b 1
