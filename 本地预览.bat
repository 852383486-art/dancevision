@echo off
chcp 65001 >nul
title DanceVision 本地预览
echo ============================================
echo   DanceVision 本地预览
echo   启动后浏览器访问: http://127.0.0.1:8090
echo   关闭本窗口即停止
echo ============================================
cd /d "%~dp0"

python --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo [提示] 需要 Python。也可用其他静态服务器托管本目录。
    pause
    exit /b 1
)

python serve.py
pause
