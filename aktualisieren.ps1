# Holt den neuesten geprüften Stand von GitHub (Zweig main) und baut die App nur dann neu, wenn es etwas Neues gibt.
# Startet die neue Fassung nicht sauber, läuft danach wieder die alte.
# Aufruf: powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
Set-Location $PSScriptRoot
$env:GIT_TERMINAL_PROMPT = '0'

# Austausch mit der App: sie legt «anfrage» ab, dieses Skript meldet das Ergebnis in «stand.json»
$betrieb = Join-Path $PSScriptRoot 'betrieb'
New-Item -ItemType Directory -Force $betrieb | Out-Null
function Melde($laeuft, $ok, $text) {
  $stand = @{ version = "$(git rev-parse HEAD)"; laeuft = $laeuft; ok = $ok; meldung = $text; zeit = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') }
  # Erst daneben schreiben und dann ersetzen, damit die App nie eine halbe Datei liest
  $ziel = Join-Path $betrieb 'stand.json'
  [IO.File]::WriteAllText("$ziel.neu", ($stand | ConvertTo-Json))
  Move-Item -Force "$ziel.neu" $ziel
}
function Abbruch($text) { Melde $false $false $text; Write-Output "FEHLER: $text"; exit 1 }

# Nur ein Lauf gleichzeitig. Windows gibt die Sperre am Ende des Skripts von selbst frei.
try { $sperre = [IO.File]::Open((Join-Path $betrieb 'sperre'), 'OpenOrCreate', 'ReadWrite', 'None') }
catch { Write-Output 'Es läuft schon eine Aktualisierung.'; exit 0 }
Remove-Item (Join-Path $betrieb 'anfrage') -ErrorAction SilentlyContinue
Melde $true $true ''

function Starte { docker compose up -d --build --wait --wait-timeout 90; return }

docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE) { Abbruch 'Docker läuft nicht. Starte es mit: docker desktop start' }
if (git status --porcelain) { Abbruch 'Es gibt lokale Änderungen in diesem Ordner. Es wurde nichts aktualisiert.' }

git fetch --quiet origin main
if ($LASTEXITCODE) { Abbruch 'GitHub ist nicht erreichbar.' }
$alt = git rev-parse HEAD

# Nur einen Stand installieren, bei dem der Ablauf «Prüfen» auf GitHub bestanden hat.
# So landet ein fehlerhafter Commit auf main nie auf diesem Rechner.
$repo = (git remote get-url origin) -replace '^.*github\.com[:/]', '' -replace '\.git$', ''
try {
  $laeufe = Invoke-RestMethod -UseBasicParsing -TimeoutSec 30 -Headers @{ 'User-Agent' = 'linkedin-post-generator-aktualisierung' } `
    -Uri "https://api.github.com/repos/$repo/actions/workflows/pruefen.yml/runs?branch=main&event=push&status=success&per_page=1"
} catch { Abbruch 'GitHub meldet gerade nicht, welcher Stand geprüft ist. Es wurde nichts aktualisiert.' }
$neu = "$($laeufe.workflow_runs[0].head_sha)"
if (-not $neu) { Abbruch 'Auf GitHub gibt es noch keinen geprüften Stand. Es wurde nichts aktualisiert.' }
git merge-base --is-ancestor $neu origin/main
if ($LASTEXITCODE) { Abbruch 'Der geprüfte Stand gehört nicht zu main. Es wurde nichts aktualisiert.' }
$ungeprueft = (git rev-parse origin/main) -ne $neu
git merge-base --is-ancestor $neu $alt
if ($LASTEXITCODE -eq 0) {
  $text = if ($ungeprueft) { 'Du hast die neueste geprüfte Version. Eine neuere wird auf GitHub noch geprüft.' } else { 'Du hast die neueste Version.' }
  Melde $false $true $text; Write-Output "Schon aktuell ($($alt.Substring(0, 7)))."; exit 0
}

$merker = Join-Path (git rev-parse --git-dir) 'fehlgeschlagene-aktualisierung'
if ((Test-Path $merker) -and (Get-Content $merker) -eq $neu) { Abbruch "Stand $($neu.Substring(0, 7)) liess sich schon einmal nicht starten. Warte auf einen neueren Stand, oder lösche $merker für einen neuen Versuch." }

git merge --ff-only --quiet $neu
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
Melde $false $true 'Das Update ist installiert. Lade die Seite neu.'
Write-Output "Aktualisiert: $($alt.Substring(0, 7)) auf $($neu.Substring(0, 7))."
