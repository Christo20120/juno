@echo off
cd /d "%~dp0"
set ELECTRON_RUN_AS_NODE=
if not exist models\voice\lexicon-more.txt powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install Juno.ps1" -PrepareOnly
start "" node_modules\electron\dist\electron.exe .
