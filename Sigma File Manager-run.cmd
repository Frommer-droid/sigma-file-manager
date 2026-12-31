@echo off
cd /d "%~dp0"
set CARGO_BUILD_JOBS=4
call npm run tauri:dev
