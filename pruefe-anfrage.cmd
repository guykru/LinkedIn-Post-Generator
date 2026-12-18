@if exist "%~dp0betrieb\anfrage" powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "%~dp0aktualisieren.ps1" > "%~dp0aktualisierung.log" 2>&1
