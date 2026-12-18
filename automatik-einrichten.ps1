# Richtet eine geplante Windows-Aufgabe ein, die alle 15 Minuten aktualisieren.ps1 ausführt, solange der Benutzer angemeldet ist.
# Das Ergebnis des letzten Laufs steht in aktualisierung.log.
# Entfernen: Unregister-ScheduledTask -TaskName 'LinkedIn Post Generator aktualisieren'
$ErrorActionPreference = 'Stop'
$skript = Join-Path $PSScriptRoot 'aktualisieren.ps1'
$log = Join-Path $PSScriptRoot 'aktualisierung.log'
$befehl = "& '$skript' *> '$log'; exit `$LASTEXITCODE"
$kodiert = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($befehl))
# conhost --headless verhindert, dass alle 15 Minuten kurz ein Fenster aufgeht
$aktion = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand $kodiert"
$takt = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
$optionen = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 14)
Register-ScheduledTask -TaskName 'LinkedIn Post Generator aktualisieren' -Description 'Holt neue Stände von GitHub und baut die App bei Bedarf neu.' -Action $aktion -Trigger $takt -Settings $optionen -Force | Out-Null
Write-Output 'Die App aktualisiert sich jetzt alle 15 Minuten von selbst.'
