@echo off
title DanceVision Publish to GitHub Pages
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0publish.ps1"
pause
