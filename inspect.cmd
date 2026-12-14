@echo off
start "ChromeDev" "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="C:\ChromeDevSession"
timeout /t 3 /nobreak > nul