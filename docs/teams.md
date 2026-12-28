# Als App in Microsoft Teams (SharePoint-App)

Der LinkedIn Post Generator läuft als SharePoint-App (SharePoint Framework) und lässt sich als persönliche App in der linken Leiste von Teams anheften. Es braucht keinen eigenen Server und keinen laufenden Rechner. Der Quelltext liegt in `spfx/`.

## Wie es funktioniert

- **Oberfläche:** dieselbe wie im Prototyp und in der Docker-Version (`prototype/`), beim Bauen in das Paket kopiert.
- **Claude:** wird direkt aus Teams mit dem **eigenen Anthropic-Schlüssel der Person** aufgerufen. Die Kosten laufen über ihr Anthropic-Konto.
- **Kosten:** Jeder Aufruf wird mit Modell und Tokens im OneDrive gezählt (`verbrauch.json`). Unter **Einstellungen → Modell und Kosten** stehen die geschätzten Kosten des Monats, das Modell und ein Monatslimit (Standard 20 US-Dollar). Ist es erreicht, ruft die App Claude bis Monatsende nicht mehr auf. Das Limit gilt nur in dieser App. Die Ausgabengrenze in der Anthropic Console wirkt zusätzlich und ist die sichere Grenze.
- **Daten:** Schlüssel, Firmenprofil, Stilvorlage, Gründlichkeit, Modell und Limit, Verbrauch, Entwürfe und die Ideen-Box (Ordner `ideen/`, eine Datei je Idee) liegen im **App-Ordner des OneDrive der Person** (`Apps/…/linkedin-post-generator`). Dazu merkt sich die App je Woche, dass der Wochenstart-Autopilot gelaufen ist (eine kleine Datei je Woche). Alles bleibt bei jedem Update erhalten.
- **Mikrofon:** Für «Einsprechen» meldet das Teams-Paket die Berechtigung «Medien» an (`devicePermissions`). Teams fragt jede Person beim ersten Mal, ob die App das Mikrofon verwenden darf.
- **Rechte:** Die App fragt nur `Files.ReadWrite.AppFolder` an, also Zugriff auf einen App-Ordner, nicht auf die übrigen Dateien. Achtung: Alle SharePoint-Apps (SPFx) eines Mandanten teilen sich diesen App-Ordner und die Berechtigung. Eine andere SPFx-App im selben Mandanten könnte die Dateien darin also auch lesen.

## Paket bauen

```bash
cd spfx
npm ci
npm test
npm run build
```

Das Paket liegt danach in `spfx/sharepoint/solution/linkedin-post-generator.sppkg`. Bei jedem Push auf `main` baut GitHub es auch selbst (Aktion «SharePoint-App», Artefakt `linkedin-post-generator-sppkg`).

## Nur für eine Person bereitstellen und anheften

Mit einem Konto, das SharePoint und Teams verwalten darf:

1. **SharePoint Admin Center → Mehr Features → Apps → Öffnen → Hochladen:** das `.sppkg` wählen. Im Dialog **nicht** für alle Websites aktivieren, nur bereitstellen.
2. **SharePoint Admin Center → Erweitert → API-Zugriff:** die Anfrage «Microsoft Graph, Files.ReadWrite.AppFolder» genehmigen.
3. **Teams-Paket bauen:** Die automatische Übergabe an Teams («Mit Teams synchronisieren») scheitert, weil SharePoint Platzhalter wie `*.sharepoint.com` ins Teams-Manifest schreibt, die Teams ablehnt. Deshalb `spfx/teams-paket/manifest.json` nehmen, `{{SHAREPOINT}}` durch die eigene Adresse ersetzen (z. B. `firma.sharepoint.com`) und zusammen mit `color.png` und `outline.png` (aus `spfx/teams/`, umbenannt) als ZIP packen. Die `version` im Manifest bei jedem Update erhöhen.
4. **[Teams Admin Center](https://admin.teams.microsoft.com) → Teams-Apps → Apps verwalten → Hochladen:** das ZIP wählen. Danach in der App unter **Benutzer und Gruppen → Verfügbarkeit → Zugriff verwalten** «Verfügbar für» und «Installieren für» auf die gewünschte Person setzen.
5. **Teams-Apps → Einrichtungsrichtlinien → Hinzufügen:** eine neue Richtlinie, zum Beispiel «LinkedIn Post nur Guy». Unter **Angeheftete Apps** dieselben Apps wie in der globalen Richtlinie aufnehmen und den LinkedIn Post Generator an die gewünschte Stelle schieben, etwa als 8. direkt nach «Meet». Speichern und unter **Benutzer verwalten** nur dieser Person zuweisen.

Teams übernimmt die Richtlinie nach einigen Stunden, spätestens nach 24 Stunden. Abmelden und neu anmelden kann es beschleunigen.

## Update

Neues `.sppkg` im App-Katalog hochladen und die bestehende Version ersetzen. Die Daten im OneDrive bleiben unberührt.

Ändert sich auch `spfx/teams-paket/manifest.json` (neue `version`), zusätzlich das ZIP neu packen und im Teams Admin Center in der App unter **Neue Version → Hochladen** einspielen. Das war zuletzt mit Manifest 1.2.0 (Mikrofon) nötig.

## Erster Start

1. In der [Anthropic Console](https://platform.claude.com) einen **eigenen Schlüssel nur für diese App** anlegen und für ihn (bzw. den Workspace) eine **tiefe Ausgabengrenze** setzen, zum Beispiel 20 US-Dollar im Monat.
2. Unter **Einstellungen** den Schlüssel eintragen. Die App prüft ihn und speichert ihn **verschlüsselt** im eigenen OneDrive (siehe unten). Sie zeigt ihn danach nicht mehr an. Auf jedem weiteren Gerät gibst du ihn einmal neu ein. Danach gilt er auf allen diesen Geräten zugleich, bis zu zehn. Trägst du einen anderen Schlüssel ein, fragen die übrigen Geräte einmal nach dem neuen. «Schlüssel entfernen» löscht ihn auf allen Geräten.
3. Unter **Modell und Kosten** Modell und Monatslimit prüfen.

## Datenschutz und Nutzung

Texte gehen zum Schreiben an Anthropic (Claude), sonst an niemanden. Alles Gespeicherte liegt im OneDrive der Person. Der Schlüssel liegt dort verschlüsselt (AES-256-GCM), je Gerät in einer eigenen Kopie. Den Geräteschlüssel dazu erzeugt Teams auf dem jeweiligen Gerät, er lässt sich nicht auslesen und verlässt das Gerät nie. Wer nur die Datei im OneDrive hat, also Administratoren, ein synchronisiertes Gerät oder eine Kopie, kann den Schlüssel nicht lesen. Neben den Kopien steht ein Fingerabdruck (SHA-256) des Schlüssels, damit ein Gerät erkennt, ob die anderen denselben haben. Daraus lässt sich der Schlüssel nicht zurückrechnen. Grenze: Eine andere SharePoint-App im selben Mandanten läuft im selben Browser-Bereich und könnte den Geräteschlüssel benutzen. Installiert deshalb nur SPFx-Apps, denen ihr vertraut, und setzt in der Anthropic Console eine Ausgabengrenze. Ein Schlüssel, der von früher noch lesbar im OneDrive liegt, wird beim nächsten Öffnen verschlüsselt. Die App erfindet keine Zahlen, Kunden, Namen oder Zitate.

## Geprüft

- 18.12.2026, Mandant flexunite: SharePoint Online erzwingt nur `script-src`, nicht `connect-src`. Der direkte Aufruf an `api.anthropic.com` mit dem Kopf `anthropic-dangerous-direct-browser-access` geht durch (CORS erlaubt). Die Berechtigung `Files.ReadWrite.AppFolder` ist genehmigt.
- «Mit Teams synchronisieren» meldet Fehler 400, das Teams Admin Center nennt den Grund: Platzhalter in `validDomains` sind verboten. Mit festen Adressen (siehe Schritt 3) klappt das Hochladen.
