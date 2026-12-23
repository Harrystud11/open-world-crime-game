@echo off
title Neon Tide - launcher
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node.js from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "dist\index.html" (
  echo First-time setup: installing packages and building the game...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
  call npm run build
  if errorlevel 1 (
    echo Build failed.
    pause
    exit /b 1
  )
)

node server.js
if errorlevel 1 pause
