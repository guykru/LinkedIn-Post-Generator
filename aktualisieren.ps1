# Holt den neuesten Stand von GitHub (Zweig main) und baut die App nur dann neu, wenn es etwas Neues gibt.
# Startet die neue Fassung nicht sauber, läuft danach wieder die alte.
# Aufruf: powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
Set-Location $PSScriptRoot
$env:GIT_TERMINAL_PROMPT = '0'

function Abbruch($text) { Write-Output "FEHLER: $text"; exit 1 }
function Starte { docker compose up -d --build --wait --wait-timeout 90; return }

docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE) { Abbruch 'Docker läuft nicht. Starte es mit: docker desktop start' }
if (git status --porcelain) { Abbruch 'Es gibt lokale Änderungen in diesem Ordner. Es wurde nichts aktualisiert.' }

git fetch --quiet origin main
if ($LASTEXITCODE) { Abbruch 'GitHub ist nicht erreichbar.' }
$alt = git rev-parse HEAD
$neu = git rev-parse origin/main
git merge-base --is-ancestor $neu $alt
if ($LASTEXITCODE -eq 0) { Write-Output "Schon aktuell ($($alt.Substring(0, 7)))."; exit 0 }

$merker = Join-Path (git rev-parse --git-dir) 'fehlgeschlagene-aktualisierung'
if ((Test-Path $merker) -and (Get-Content $merker) -eq $neu) { Abbruch "Stand $($neu.Substring(0, 7)) liess sich schon einmal nicht starten. Warte auf einen neueren Stand, oder lösche $merker für einen neuen Versuch." }

git merge --ff-only --quiet origin/main
if ($LASTEXITCODE) { Abbruch 'Der lokale Stand weicht von GitHub ab. Es wurde nichts aktualisiert.' }
Starte | Out-Host
if ($LASTEXITCODE) {
  Set-Content -Path $merker -Value $neu
  git reset --quiet --keep $alt
  Starte | Out-Host
  if ($LASTEXITCODE) { Abbruch 'Die neue Fassung startet nicht, und die alte liess sich auch nicht wiederherstellen.' }
  Abbruch "Die neue Fassung $($neu.Substring(0, 7)) startet nicht. Die alte läuft weiter."
}
if (Test-Path $merker) { Remove-Item $merker }
Write-Output "Aktualisiert: $($alt.Substring(0, 7)) auf $($neu.Substring(0, 7))."
