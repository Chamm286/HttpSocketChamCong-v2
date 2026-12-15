@echo off
setlocal
cd /d "%~dp0"

echo ============================================================
echo   HttpSocketChamCong - Build va mo Server Dashboard
echo   (Server CHI mo UI, KHONG tu bat ServerSocket / MySQL)
echo ============================================================

echo [1/4] Kiem tra Java...
java -version >nul 2>&1
if errorlevel 1 (
    echo Khong tim thay java. Hay cai JDK 21 va them vao PATH.
    pause
    exit /b 1
)

echo [2/4] Tao danh sach source...
if exist bin rmdir /s /q bin
mkdir bin
dir /s /b src\*.java > sources-all.txt

rem sources-server.txt: server headless, KHONG gom client JavaFX va ServerApp (JavaFX UI)
findstr /v /i /c:"\client\ClientApp.java" /c:"\client\SocketHttpClient.java" /c:"\server\ServerApp.java" sources-all.txt > sources-server.txt

echo [3/4] Bien dich toan bo source (Server + Client)...
javac --release 21 -encoding UTF-8 -d bin ^
  --module-path "lib\javafx-sdk-21.0.5\lib" ^
  --add-modules javafx.controls,javafx.fxml ^
  -cp "lib\mysql-connector-j-26.7.0.jar;lib\ikonli-core-12.3.1.jar;lib\ikonli-javafx-12.3.1.jar;lib\ikonli-fontawesome5-pack-12.3.1.jar;lib\ikonli-fontawesome-pack-12.3.1.jar" ^
  @sources-all.txt
if errorlevel 1 (
    echo Compile that bai. Kiem tra JDK/JavaFX/MySQL driver.
    pause
    exit /b 1
)

echo [4/4] Mo Server Dashboard (trang thai mac dinh: SERVER OFF)...
start "ChamCong ServerApp" cmd /k java --module-path "lib\javafx-sdk-21.0.5\lib" --add-modules javafx.controls,javafx.fxml -cp "bin;lib\mysql-connector-j-26.7.0.jar;lib\ikonli-core-12.3.1.jar;lib\ikonli-javafx-12.3.1.jar;lib\ikonli-fontawesome5-pack-12.3.1.jar;lib\ikonli-fontawesome-pack-12.3.1.jar" com.httpchamcong.server.ServerApp

echo.
echo Da mo Server Dashboard.
echo   1. Bam "BAT SERVER" de mo ServerSocket TCP + ket noi MySQL.
echo   2. May khac trong LAN mo web client:  http://192.168.2.77:2020/
echo      Tren may server co the dung:          http://localhost:2020/
echo      Hoac desktop client bang lenh trong README.md.
echo.
pause
