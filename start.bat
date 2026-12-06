@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
start "" http://localhost:3000
echo Party Games running. Close this window to stop it.
node server.js
