# Baut das Teams-Paket (ZIP) für die eigene HTTPS-Adresse der App.
# Aufruf: .\teams\paket-bauen.ps1 -Adresse surface-laptop.beispiel.ts.net
param([Parameter(Mandatory)][string]$Adresse)
$ErrorActionPreference = 'Stop'
if ($Adresse -notmatch '^[a-z0-9.-]+$') { throw 'Nur den Rechnernamen angeben, ohne https:// und ohne Pfad.' }
$ordner = $PSScriptRoot
$ziel = Join-Path $ordner 'linkedin-post-generator-teams.zip'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('teams-' + [guid]::NewGuid())
New-Item -ItemType Directory $tmp | Out-Null
$json = (Get-Content (Join-Path $ordner 'manifest.json') -Raw -Encoding UTF8).Replace('{{ADRESSE}}', $Adresse)
[IO.File]::WriteAllText((Join-Path $tmp 'manifest.json'), $json, (New-Object Text.UTF8Encoding $false))
Copy-Item (Join-Path $ordner 'color.png'), (Join-Path $ordner 'outline.png') $tmp
Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $ziel -Force
Remove-Item $tmp -Recurse
Write-Host "Paket gebaut: $ziel"
