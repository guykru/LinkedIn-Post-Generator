# SharePoint-App in Teams (Stufe 1b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der LinkedIn Post Generator läuft als SharePoint-App (SPFx) als persönliche App in Teams, ohne eigenen Server und unabhängig vom Surface; jede Person hinterlegt ihren eigenen Anthropic-Schlüssel, und Schlüssel, Profil und Entwürfe liegen pro Person in ihrem OneDrive und überstehen jedes Update.

**Architecture:** Ein SPFx-Webpart ohne Framework zeichnet die bestehende Oberfläche aus `prototype/` (gleiches `app.js`, `logic.js`, `style.css`) und setzt vorher eine dritte Laufzeit `window.claude` ein, wie es `server/laufzeit.js` für Docker tut. Diese Laufzeit spricht Claude direkt aus dem Browser an (Anthropic-SDK mit `dangerouslyAllowBrowser`, Schlüssel der Person) und speichert über Microsoft Graph im App-Ordner des OneDrive der Person. Die Abfrage-Schleife an Claude (Fortsetzungen, Websuche, Fehler) wird aus `server/server.js` in eine gemeinsame Datei gezogen, damit Server und SharePoint-App dieselbe benutzen.

**Tech Stack:** SharePoint Framework 1.24 (Node 22/24/26), TypeScript nur in der Webpart-Hülle, sonst die bestehenden ES-Module; `@anthropic-ai/sdk`; Microsoft Graph über `MSGraphClientV3`; Tests mit `node --test`.

**Spec:** Guys Entscheide vom 18.12.2026 im Thread «App in Teams für mich bereitstellen»: SharePoint-App statt gehosteter Web-App, Schlüssel pro Person, Daten pro Person, unabhängig vom Surface, zuerst nur für Guy an Position 8 nach «Meet». Dazu das Konzept `docs/superpowers/specs/2026-12-18-linkedin-post-generator-design.md`.

## Global Constraints

- Schweizer Schreibweise, nie ß, immer ss: Oberfläche, Meldungen, Doku, Commits.
- Oberfläche, Doku und Commit-Nachrichten auf Deutsch.
- Die Ehrlichkeitsregel in den Aufträgen an Claude bleibt unverändert (keine erfundenen Zahlen, Kunden, Namen, Zitate).
- Modell `claude-fable-5-2`, gleiche Parameter wie im Server (`max_tokens: 32000`, `effort` nach `modelTier`, Fallbacks, Websuche `web_search_20260318` mit `max_uses: 8`, höchstens 5 Fortsetzungen).
- Der Schlüssel wird nie angezeigt, nur «hinterlegt, endet auf …» (letzte 4 Zeichen).
- Graph-Recht nur `Files.ReadWrite.AppFolder` (delegiert), kein breiteres Dateirecht.
- `web/app/globals.css` und `prototype/style.css` bleiben identisch.
- Vor jedem Commit: `cd prototype && node --test test/logic.test.js`; bei `server/` zusätzlich `cd server && npm ci && npm test`; bei `spfx/` zusätzlich `cd spfx && npm test`.
- README im selben Commit nachführen (Neuigkeiten, «Was es kann», «Stand und Fahrplan», Bilder bei sichtbaren Änderungen).

## Review Focus

- **Kein oder ungültiger Schlüssel:** Die App startet, sagt klar, dass unter «Einstellungen» ein Schlüssel fehlt oder abgelehnt wurde, und stürzt nicht ab (Test in Task 4).
- **OneDrive noch leer oder App-Ordner fehlt (erster Start):** Lesen liefert «nicht vorhanden» statt Fehler, Schreiben legt den Ordner an (Test in Task 3).
- **Graph-Recht noch nicht freigegeben:** verständliche Meldung, dass die Verwaltung die API-Berechtigung im SharePoint Admin Center bestätigen muss (Test in Task 3, Fehler 403).
- **Abbruch oder Netzfehler mitten im Streaming:** gleiche Meldung wie beim Server («unterbrochen»), kein halber Entwurf gespeichert (Test in Task 4).
- **Pfade mit Sonderzeichen oder fremde Pfade an `db.doc`:** nur die bekannten Pfade aus `server/daten.js` (`pruefungFuer`) werden gespeichert, alles andere abgewiesen (Test in Task 3).

---

### Task 1: Machbarkeit im eigenen Mandanten prüfen (Spike)

Vor dem Umbau klären, was die Dokumentation offenlässt: ob SharePoint/Teams `fetch` an `https://api.anthropic.com` zulässt (CSP `connect-src`, CORS mit Kopf `anthropic-dangerous-direct-browser-access`), ob Google Fonts laden und ob der App-Ordner über Graph erreichbar ist.

**Files:**
- Create: `spfx/` (Gerüst aus `@microsoft/generator-sharepoint` 1.24, Webpart `PostGenerator`, kein Framework)
- Create: `spfx/src/webparts/postGenerator/PostGeneratorWebPart.ts` (vorerst Spike-Inhalt)

- [ ] **Step 1:** Gerüst erzeugen, `npm run build` erzeugt `spfx/sharepoint/solution/linkedin-post-generator.sppkg`.
- [ ] **Step 2:** Spike-Webpart: drei Knöpfe «Claude testen» (eine Nachricht mit Schlüssel aus einem Eingabefeld, nicht gespeichert), «OneDrive testen» (`PUT /me/drive/special/approot:/linkedin-post-generator/test.json:/content`, dann GET), «Schrift testen».
- [ ] **Step 3:** Guy lädt das Paket in den App-Katalog, bestätigt im SharePoint Admin Center unter «API-Zugriff» `Files.ReadWrite.AppFolder` und öffnet das Webpart in Teams (Desktop und Web).
- [ ] **Step 4:** Ergebnis in `docs/teams.md` unter «Geprüft» festhalten. Blockiert CSP oder CORS den Aufruf an Anthropic, Plan anhalten und Guy fragen (Ausweg: Azure Function als Vermittler).
- [ ] **Step 5:** Commit `SharePoint-App: Gerüst und Machbarkeitstest`.

### Task 2: Abfrage an Claude gemeinsam nutzen

**Files:**
- Create: `prototype/claude-auftrag.js`
- Modify: `server/server.js` (benutzt die neue Datei, `frageClaude` und `antwortText` entfallen dort)
- Test: `prototype/test/claude-auftrag.test.js`

**Interfaces:**
- Produces: `export async function frageClaude(stream, { prompt, webSearch, modelTier }, onDelta, signal): Promise<string>`; `stream(params, { signal })` liefert ein Objekt mit `on('text', fn)` und `finalMessage()` (Form von `client.beta.messages.stream`). Wirft `Error` mit `code` `abgelehnt` | `zu_lang`.
- Produces: `export const MODEL = 'claude-fable-5-2'`.

- [ ] **Step 1: Tests schreiben** (Fake-Stream wie in `server/test/server.test.js`): `liefert nur den Text nach dem letzten Werkzeugschritt`; `setzt nach pause_turn mit Container fort`; `gibt nach 5 Fortsetzungen zu_lang`; `refusal ergibt abgelehnt`; `webSearch setzt das Werkzeug web_search_20260318 mit max_uses 8`; `modelTier complex ergibt effort high, unbekannt medium`.
- [ ] **Step 2:** `cd prototype && node --test test/claude-auftrag.test.js` → FAIL (Modul fehlt).
- [ ] **Step 3:** Code aus `server/server.js` Zeilen 44–78 verschieben, ohne `Meldung`; der Server übersetzt `code` in `Meldung` mit gleichem Text wie heute.
- [ ] **Step 4:** Prototyp- und Server-Tests laufen grün.
- [ ] **Step 5:** Commit.

### Task 3: Speicher im OneDrive der Person

**Files:**
- Create: `spfx/src/speicher.js`
- Test: `spfx/test/speicher.test.js`

**Interfaces:**
- Consumes: `pruefungFuer(pfad)` und die Pfade aus `server/daten.js` (nach `prototype/pfade.js` verschieben, Server importiert von dort).
- Produces: `export function oeffneSpeicher(graph, { ordner = 'linkedin-post-generator' } = {})` mit `db` in derselben Form wie in `server/laufzeit.js` (`doc(pfad).get/set/delete`, `collection(pfad).get`) und `schluessel: { lies(): Promise<string|null>, setze(wert), loesche() }`. `graph` ist `{ get(url), put(url, body), delete(url) }` mit Promise, Fehler tragen `statusCode`.
- Dateiname pro Pfad: `encodeURIComponent(pfad).replaceAll('%2F', '~') + '.json'` im App-Ordner; Entwürfe im Unterordner `entwuerfe/`.

- [ ] **Step 1: Tests** mit Fake-Graph (Map im Speicher): `get auf fehlende Datei ergibt exists false` (Graph 404); `set dann get liefert denselben Wert`; `collection entwuerfe listet alle Entwürfe`; `unbekannter Pfad wird mit code ungueltig abgewiesen`; `ungültiger Entwurf wird abgewiesen`; `403 ergibt code keine_freigabe mit Text «Die Verwaltung muss im SharePoint Admin Center unter API-Zugriff die Berechtigung Files.ReadWrite.AppFolder bestätigen.»`; `schluessel.lies ohne Datei ergibt null`.
- [ ] **Step 2:** `cd spfx && npm test` → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Tests grün, Server-Tests grün (Pfade verschoben).
- [ ] **Step 5:** Commit.

### Task 4: Laufzeit für Microsoft 365

**Files:**
- Create: `spfx/src/laufzeit-m365.js`
- Test: `spfx/test/laufzeit-m365.test.js`

**Interfaces:**
- Consumes: `frageClaude` (Task 2), `oeffneSpeicher` (Task 3).
- Produces: `export function baueLaufzeit({ speicher, neuerClient, benutzerId })` → Objekt für `window.claude` mit `use(name)` für `sample`, `db`, `user`, `downloads` (wie `server/laufzeit.js`) und `einstellungen: { status, speichern, entfernen }`, ohne `version` und `aktualisieren`. `neuerClient(apiKey)` liefert einen Anthropic-Client; in der Webpart-Hülle `new Anthropic({ apiKey, dangerouslyAllowBrowser: true })`.
- `status()` → `{ hinterlegt: boolean, endung: string|null }`; `speichern(wert)` prüft Form `^sk-ant-[\w-]{1,300}$` und den Schlüssel mit `client.models.list({ limit: 1 })`, bevor er im OneDrive landet.

- [ ] **Step 1: Tests:** `sample ohne Schlüssel wirft kein_schluessel mit Hinweis auf Einstellungen`; `sample streamt Teiltexte an onText und liefert den Endtext`; `401 von Anthropic ergibt schluessel_ungueltig`; `Abbruch mitten im Stream ergibt unterbrochen`; `speichern mit falscher Form ergibt ungueltig und speichert nichts`; `status zeigt nur die letzten 4 Zeichen`; `user.id liefert die Entra-Objekt-ID`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementieren; Meldungstexte aus `server/server.js` `uebersetze` übernehmen (gleicher Wortlaut, «Der Server» → «Die App»).
- [ ] **Step 4:** grün.
- [ ] **Step 5:** Commit.

### Task 5: Oberfläche passt sich der SharePoint-App an

**Files:**
- Modify: `prototype/app.js`
- Test: `prototype/test/logic.test.js` (neue Textfunktion in `prototype/logic.js`)

**Interfaces:**
- Produces: `export function speicherHinweis(ort: 'claude'|'server'|'onedrive'|'browser'): string` in `logic.js`; `window.claude.ort` setzt jede Laufzeit (`server/laufzeit.js` → `'server'`, M365 → `'onedrive'`).

- [ ] **Step 1: Tests:** `speicherHinweis onedrive` = «Schlüssel, Profil und Entwürfe liegen in deinem OneDrive. Nur du siehst sie.»; die bisherigen Texte für server, claude, browser unverändert.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** `app.js`: Texte über `speicherHinweis`; Version und Update-Knopf nur, wenn `SERVER.version` existiert; Text unter dem Schlüsselfeld bei `onedrive`: «Er wird in deinem OneDrive gespeichert und danach nirgends mehr angezeigt. Die Kosten laufen über dein Anthropic-Konto.»
- [ ] **Step 4:** Prototyp-, Server- und Web-Tests grün (CSS unverändert).
- [ ] **Step 5:** Commit.

### Task 6: Webpart, Teams-Paket und Anleitung

**Files:**
- Modify: `spfx/src/webparts/postGenerator/PostGeneratorWebPart.ts` (Spike-Inhalt ersetzen)
- Create: `spfx/scripts/kopiere-oberflaeche.mjs` (kopiert `prototype/app.js`, `logic.js`, `style.css`, `claude-auftrag.js`, `pfade.js` und das HTML der Hülle nach `spfx/src/oberflaeche/` vor jedem Build)
- Modify: `spfx/config/package-solution.json` (`webApiPermissionRequests`: `Microsoft Graph` / `Files.ReadWrite.AppFolder`; `skipFeatureDeployment: true`; Version aus `spfx/package.json`)
- Modify: `spfx/src/webparts/postGenerator/PostGeneratorWebPart.manifest.json` (`supportedHosts: ["TeamsPersonalApp", "SharePointFullPage"]`)
- Create: `spfx/teams/` mit `color.png` und `outline.png` aus `teams/`
- Delete: `teams/` (Tailscale-Weg), Rückbau von `TEAMS` in `server/server.js`, `server/start.js`, `docker-compose.yml` samt Tests
- Modify: `docs/teams.md` (neu: SharePoint-Weg), `README.md`
- Create: `.github/workflows/spfx.yml` (baut bei Push auf main das `.sppkg` und hängt es als Artefakt an)

- [ ] **Step 1:** Hülle: `render()` setzt das Markup von `<div class="shell">…</div>` aus `prototype/index.html`, lädt `style.css` und die Schrift, setzt `window.claude = baueLaufzeit({ speicher: oeffneSpeicher(graphAdapter), neuerClient, benutzerId: this.context.pageContext.aadInfo.userId })` und importiert danach `app.js`.
- [ ] **Step 2:** `cd spfx && npm run build` erzeugt das Paket; `npm test` grün.
- [ ] **Step 3:** Auf SharePoint als ganze Seite prüfen (`gulp serve` bzw. Workbench), Screenshot nach `docs/images/teams-app.png`.
- [ ] **Step 4:** README: Neuigkeit, «Was es kann» (Teams-App, Schlüssel pro Person, Daten im OneDrive), Fahrplan 1b; `docs/teams.md` mit den Schritten von Task 7.
- [ ] **Step 5:** Commit, Branch pushen, PR öffnen.

### Task 7: Nur für Guy bereitstellen (mit Guy, im Browser als GA)

- [ ] **Step 1:** SharePoint Admin Center → «Mehr Features» → Apps → App-Katalog: `.sppkg` hochladen, «Für alle Websites verfügbar machen» nicht anhaken; «Zu Teams hinzufügen».
- [ ] **Step 2:** SharePoint Admin Center → Erweitert → API-Zugriff: `Files.ReadWrite.AppFolder` bestätigen.
- [ ] **Step 3:** Teams Admin Center → Teams-Apps → Apps verwalten: App nur für Guy verfügbar machen.
- [ ] **Step 4:** Einrichtungsrichtlinie «LinkedIn Post nur Guy» (Kopie der globalen), App als 8. nach «Meet» anheften, nur Guy zuweisen. Wirkung bis 24 Stunden.
- [ ] **Step 5:** In Teams öffnen, Schlüssel hinterlegen, einen Post erzeugen, Teams neu starten und prüfen, dass Profil und Entwurf noch da sind. Ein Update (neues `.sppkg`) einspielen und erneut prüfen.

## Offene Punkte (vor Task 6 mit Guy klären)

- **Firmenprofil:** liegt in diesem Plan pro Person im OneDrive. Soll es für alle gleich sein, braucht es eine gemeinsame Ablage (z. B. Liste auf einer SharePoint-Seite).
- **Automatische Updates:** Der Workflow baut das Paket. Das Hochladen in den App-Katalog bleibt vorerst Handarbeit, weil es eine App-Registrierung mit Rechten auf den Katalog bräuchte.
- **Schlüssel im OneDrive:** liegt unverschlüsselt im App-Ordner der Person. Sie und Administratoren mit Zugriff auf ihr OneDrive können ihn lesen.
