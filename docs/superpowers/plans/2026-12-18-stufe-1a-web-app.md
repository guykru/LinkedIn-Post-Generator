# Stufe 1a: Gehostete Web-App (Kern) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Die Funktionen des Prototyps als eigenständige, gehostete Web-App für Kollegen bei flexunite: Anmeldung, Firmenbereich, eigener KI-Schlüssel pro Person, Interview, drei Varianten, aktuelle Themen, Bild zum Post, Entwürfe.

**Architecture:** Ein Next.js-Projekt (App Router) in `web/` für Oberfläche und Server. Die geprüfte Logik aus `prototype/logic.js` wandert unverändert nach `web/lib/post-logic/`. Alle Aufrufe an die Anthropic-API laufen über Server-Routen mit dem Schlüssel der angemeldeten Person. Postgres über Supabase mit Row Level Security trennt Firmen und Personen.

**Tech Stack:** Next.js (aktuelle stabile Version), TypeScript, Supabase (Postgres, Auth per E-Mail-Link), `@anthropic-ai/sdk`, Vitest, Playwright, Hosting in einer EU-Region.

**Spec:** https://claude.ai/artifact/KeEChLCYencj2VuMf54xnM (Verweis in `docs/superpowers/specs/2026-12-18-linkedin-post-generator-design.md`)

**Entwurf, noch nicht freigegeben.** Offen ist, ob der KI-Schlüssel pro Person (so steht es unten) oder pro Firma mit optionalem persönlichem Schlüssel hinterlegt wird. Task 3 und das Datenmodell werden nach Guys Antwort angepasst.

**Nicht in diesem Plan, je ein eigener Plan danach:**
- 1b: Anmeldung mit Microsoft-Firmenkonto, Teams-Paket, SharePoint-Webpart (wartet auf die App-Registrierung im Mandanten)
- 1c: Veröffentlichen auf LinkedIn nach Bestätigung (wartet auf die App-Registrierung bei LinkedIn)

## Global Constraints

- Modell: `claude-fable-5-2`. Modellname steht an genau einer Stelle (`web/lib/ai/model.ts`).
- Der KI-Schlüssel einer Person verlässt den Server nie und erscheint in keinem Log. Gespeichert wird er verschlüsselt (AES-256-GCM, Schlüssel aus der Umgebungsvariable `KEY_ENCRYPTION_SECRET`, 32 Byte base64).
- Schweizer Rechtschreibung: nie ß, immer ss, in Oberfläche, Aufträgen an die KI und allen KI-Antworten (`ohneEszett` auf jede Antwort).
- Ehrlichkeitsregel aus `logic.js` (`EHRLICH`) wird wörtlich übernommen und nie abgeschwächt.
- Oberfläche und Posts auf Deutsch. Gestaltung wie im Prototyp: Grund `#050705`, Akzent `#8FDC3C`, Schrift Schibsted Grotesk, eckige Knoten, Radius 4 px.
- Texte der KI und aus dem Netz werden nie als HTML eingesetzt. Links nur mit `https:`.
- Eingaben werden auf 4000 Zeichen gekürzt (`clip`).
- Jede Tabelle mit Nutzerdaten hat Row Level Security. Keine Abfrage mit dem Service-Schlüssel aus Routen, die Nutzer aufrufen.
- Aktualisierung über Git: Ein Push auf `main` liefert die App automatisch neu aus, aber nur mit bestandenen Tests. Kein Schritt von Hand auf dem Server.
- README-Regel aus `CLAUDE.md`: bei sichtbaren Änderungen Neuigkeiten, Funktionsliste und Bilder nachführen.
- Vor dem ersten Befehl jeder Aufgabe die aktuelle Dokumentation der genutzten Bibliothek lesen (Next.js, Supabase SSR, Anthropic SDK inklusive Websuche). Versionen nicht aus dem Gedächtnis festlegen.

## Review Focus

- Person A liest oder ändert Entwürfe von Person B derselben Firma: muss scheitern. Test in Task 2.
- Person einer Firma liest das Firmenprofil einer anderen Firma: muss scheitern. Test in Task 2.
- Ungültiger, abgelaufener oder fehlender KI-Schlüssel: verständliche Meldung mit Link zu den Einstellungen, kein Absturz, kein Schlüssel im Fehlertext. Test in Task 4.
- KI liefert kein lesbares JSON oder weniger als drei Varianten: Meldung «Versuche es noch einmal», Eingaben bleiben erhalten. Test in Task 5.
- Mitglied ohne Verwalterrolle versucht, das Firmenprofil zu ändern oder jemanden einzuladen: muss scheitern. Test in Task 2.

---

## Dateien

```
web/
  app/(auth)/anmelden/page.tsx         Anmeldung per E-Mail-Link
  app/(app)/layout.tsx                 Seitenleiste, Menü, Logo
  app/(app)/neu/page.tsx               Stichworte, Rückfragen, Varianten
  app/(app)/themen/page.tsx            Aktuelle Themen
  app/(app)/entwuerfe/page.tsx         Meine Entwürfe
  app/(app)/profil/page.tsx            Firmenprofil und Stilvorlage
  app/(app)/einstellungen/page.tsx     KI-Schlüssel, Mitglieder einladen
  app/api/ai/fragen/route.ts           POST: drei Rückfragen
  app/api/ai/post/route.ts             POST: drei Varianten
  app/api/ai/ueberarbeiten/route.ts    POST: Überarbeitung, gestreamt
  app/api/ai/themen/route.ts           POST: Themensuche mit Websuche
  app/api/schluessel/route.ts          PUT, DELETE: KI-Schlüssel der Person
  components/                          Chips, Schritte, Vorschau, BildZumPost, Pruefliste
  lib/post-logic/index.ts              aus prototype/logic.js, typisiert
  lib/ai/model.ts                      Modellname
  lib/ai/client.ts                     Anthropic-Client mit dem Schlüssel der Person
  lib/crypto/keybox.ts                 Ver- und Entschlüsseln des Schlüssels
  lib/supabase/{server,browser}.ts     Supabase-Clients
  lib/bild/zeichnen.ts                 Bild zum Post auf Canvas, aus prototype/app.js
  supabase/migrations/0001_schema.sql  Tabellen und Regeln
  tests/                               Vitest (Einheit), tests/rls (Datenbankregeln), e2e/ (Playwright)
```

## Datenmodell (Task 2 legt es an)

| Tabelle | Spalten | Lesen | Schreiben |
| --- | --- | --- | --- |
| `firmen` | `id uuid pk`, `name text`, `erstellt timestamptz` | Mitglieder der Firma | Verwalter |
| `mitglieder` | `firma_id`, `user_id` (auth.users), `rolle text check in ('verwalter','mitglied')`, pk beide | Mitglieder der Firma | Verwalter |
| `firmenprofile` | `firma_id pk`, `was text`, `wen text`, `tabu text` | Mitglieder der Firma | Verwalter |
| `personen` | `user_id pk`, `stil text`, `schluessel_chiffre text null`, `schluessel_endung text null` | nur die Person | nur die Person |
| `entwuerfe` | `id uuid pk`, `user_id`, `firma_id`, `titel`, `ton`, `varianten jsonb`, `pruefen jsonb`, `quelle jsonb null`, `erstellt` | nur die Person | nur die Person |
| `themen` | `id uuid pk`, `branche text`, `woche date`, `themen jsonb`, `ohne_suche bool` | alle Angemeldeten | nur Server-Funktion |
| `einladungen` | `id`, `firma_id`, `email`, `rolle`, `eingeloest timestamptz null` | Verwalter | Verwalter |

`schluessel_chiffre` wird über eine Sicht ohne diese Spalte an den Browser gegeben. Der Browser sieht nur `schluessel_endung` (die letzten vier Zeichen).

---

### Task 1: Projektgerüst und Logik übernehmen

**Files:** Create `web/` (Next.js mit TypeScript, App Router), `web/lib/post-logic/index.ts`, `web/tests/post-logic.test.ts`, `web/vitest.config.ts`

**Interfaces:**
- Produces: alle Exporte aus `prototype/logic.js` mit denselben Namen, typisiert: `clip`, `safeUrl`, `buildQuestionsPrompt`, `parseQuestions`, `buildPostPrompt`, `parseVariants`, `buildTopicsPrompt`, `parseTopics`, `buildRefinePrompt`, `extractJson`, `ohneEszett`, `bildzeileOderErsterSatz`, `wrapText`, `TOENE`, `LAENGEN`, `BRANCHEN`, `MAX_INPUT`, `BILDZEILE_MAX`. Typen `Profil {was, wen, tabu}`, `Variante {titel, text, bildzeile}`, `Thema {rubrik, titel, warum, quelle_titel, quelle_url: string | null}`.

- [ ] Step 1: Next.js-Projekt in `web/` anlegen, Vitest einrichten, `npm test` als Skript.
- [ ] Step 2: `prototype/test/logic.test.js` nach `web/tests/post-logic.test.ts` übertragen (alle 17 Tests, gleiche Erwartungen). Run `npm test`, erwartet: FAIL, Modul fehlt.
- [ ] Step 3: `logic.js` nach `web/lib/post-logic/index.ts` übertragen und typisieren, Verhalten unverändert.
- [ ] Step 4: Run `npm test`, erwartet: 17 bestanden. Commit.

### Task 2: Datenbank, Regeln, Anmeldung

**Files:** Create `web/supabase/migrations/0001_schema.sql`, `web/lib/supabase/server.ts`, `web/lib/supabase/browser.ts`, `web/app/(auth)/anmelden/page.tsx`, `web/middleware.ts`, `web/tests/rls/regeln.test.ts`

**Interfaces:**
- Produces: `getUser(): Promise<{id: string, email: string} | null>`, `getMitgliedschaft(): Promise<{firmaId: string, rolle: 'verwalter' | 'mitglied'} | null>` in `lib/supabase/server.ts`. SQL-Funktion `firma_anlegen(name text) returns uuid`, die Firma, Profilzeile und Verwalter-Mitgliedschaft in einem Schritt anlegt. SQL-Funktion `einladung_einloesen()`, die beim ersten Login eine offene Einladung zur E-Mail in eine Mitgliedschaft verwandelt.

- [ ] Step 1: Tests in `tests/rls/regeln.test.ts` gegen lokale Supabase-Instanz mit zwei Firmen (A mit Verwalter a1 und Mitglied a2, B mit Verwalter b1):
  - a2 liest Entwürfe von a1: 0 Zeilen
  - a2 ändert einen Entwurf von a1: 0 Zeilen betroffen
  - b1 liest `firmenprofile` von A: 0 Zeilen
  - a2 ändert `firmenprofile` von A: Fehler oder 0 Zeilen
  - a2 legt eine Einladung an: Fehler
  - a1 liest `personen` von a2: 0 Zeilen
  - a1 ändert `firmenprofile` von A: 1 Zeile
- [ ] Step 2: Run, erwartet: FAIL, Tabellen fehlen.
- [ ] Step 3: Migration mit Tabellen aus «Datenmodell», Regeln und beiden Funktionen schreiben.
- [ ] Step 4: Run, erwartet: alle bestanden.
- [ ] Step 5: Anmeldeseite mit E-Mail-Link, `middleware.ts` leitet Unangemeldete nach `/anmelden`. Wer angemeldet ist und keine Mitgliedschaft hat, sieht «Firma anlegen» mit einem Namensfeld. Commit.

### Task 3: KI-Schlüssel pro Person

**Files:** Create `web/lib/crypto/keybox.ts`, `web/tests/keybox.test.ts`, `web/app/api/schluessel/route.ts`, `web/app/(app)/einstellungen/page.tsx`

**Interfaces:**
- Produces: `verschluesseln(klartext: string, secret: string): string` (Format `v1.<iv base64>.<tag base64>.<daten base64>`), `entschluesseln(chiffre: string, secret: string): string`, `ladeSchluessel(userId: string): Promise<string | null>` (nur Server).

- [ ] Step 1: Tests: Hin und zurück ergibt den Klartext; zwei Verschlüsselungen desselben Textes unterscheiden sich; veränderte Chiffre wirft; falsches Secret wirft; Chiffre enthält den Klartext nicht.
- [ ] Step 2: Run, FAIL. Step 3: `keybox.ts` mit `node:crypto` AES-256-GCM umsetzen. Step 4: Run, PASS.
- [ ] Step 5: `PUT /api/schluessel` mit `{schluessel}`: prüft Form `sk-ant-` am Anfang, prüft den Schlüssel mit einem kleinsten Aufruf an die API, speichert Chiffre und die letzten vier Zeichen. Antwort enthält nie den Schlüssel. `DELETE` löscht beides.
- [ ] Step 6: Einstellungsseite: drei Schritte «Konto bei Anthropic anlegen», «Zahlungsart hinterlegen», «Schlüssel erzeugen und hier einfügen», Feld vom Typ `password`, Anzeige «Schlüssel endet auf ••••abcd», Knopf «Schlüssel entfernen». Commit.

### Task 4: KI-Routen

**Files:** Create `web/lib/ai/model.ts`, `web/lib/ai/client.ts`, `web/app/api/ai/{fragen,post,ueberarbeiten,themen}/route.ts`, `web/tests/ai-routen.test.ts`

**Interfaces:**
- Consumes: `ladeSchluessel`, Exporte aus `lib/post-logic`.
- Produces:
  - `POST /api/ai/fragen` `{stichworte, ton, branche}` → `{fragen: string[3]}`
  - `POST /api/ai/post` `{stichworte?, ton, laenge, branche, antworten?, thema?, meinung?}` → `{id, varianten: Variante[3], pruefen: string[]}` und speichert den Entwurf
  - `POST /api/ai/ueberarbeiten` `{entwurfId, variante: 0|1|2, wunsch}` → Text-Stream, speichert am Ende
  - `POST /api/ai/themen` `{branche}` → `{themen: Thema[], stand: string, ohneSuche: boolean}`; liest zuerst `themen` der laufenden Woche, sucht nur, wenn dort nichts steht
  - Fehlerform überall: `{fehler: 'kein_schluessel' | 'schluessel_ungueltig' | 'limit' | 'antwort_unlesbar' | 'unbekannt', meldung: string}` mit Status 400, 401, 429, 502, 500
- Firmenprofil und Stil lädt der Server selbst aus der Datenbank, nie aus der Anfrage.

- [ ] Step 1: Tests mit gefälschtem Anthropic-Client: ohne Schlüssel → 400 `kein_schluessel`; API meldet 401 → 401 `schluessel_ungueltig` und der Antworttext enthält den Schlüssel nicht; API meldet 429 → 429 `limit`; Antwort ohne JSON → 502 `antwort_unlesbar`; gültige Antwort mit ß → Ergebnis ohne ß und Entwurf gespeichert; Anfrage ohne Anmeldung → 401.
- [ ] Step 2: Run, FAIL. Step 3: Routen umsetzen. Themensuche nutzt das Websuche-Werkzeug der Anthropic-API nach aktueller Dokumentation. Step 4: Run, PASS. Commit.

### Task 5: Oberfläche

**Files:** Create Seiten und Komponenten laut «Dateien», `web/lib/bild/zeichnen.ts`, `web/e2e/ablauf.spec.ts`

**Interfaces:**
- Consumes: Routen aus Task 4, `wrapText`, `BILDZEILE_MAX`.
- Produces: `zeichneBild(canvas: HTMLCanvasElement, zeile: string): Promise<void>` aus `drawBild` im Prototyp, Grösse 1200×1200.

- [ ] Step 1: Playwright-Test mit gefälschten KI-Routen: anmelden, Stichworte eingeben, drei Fragen sehen, antworten, drei Varianten sehen, Variante wechseln, «Text kopieren» zeigt «Kopiert», Bild ist sichtbar, Schlagzeile ändern zeichnet neu, Entwurf erscheint unter «Meine Entwürfe». Zweiter Test: Route antwortet `antwort_unlesbar`, Meldung erscheint, Stichworte stehen noch im Feld. Dritter Test: ohne Schlüssel führt «Weiter» zu einem Hinweis mit Link nach `/einstellungen`.
- [ ] Step 2: Run, FAIL. Step 3: Seiten nach dem Prototyp umsetzen (`prototype/app.js`, `style.css` als Vorlage für Aufbau, Texte und Gestaltung), Logo aus `branding/app-logo/logo.svg`. Bild als PNG herunterladen über einen normalen Download-Link. Step 4: Run, PASS.
- [ ] Step 5: Mitglieder einladen auf der Einstellungsseite (nur Verwalter sichtbar). Commit.

### Task 6: Installierbar und ausgeliefert

**Files:** Create `web/app/manifest.ts`, `web/public/icons/*`, `docs/betrieb.md`, `.github/workflows/pruefen.yml`, `.github/workflows/ausliefern.yml`; Modify `README.md`

- [ ] Step 1: Web-App-Manifest mit Name «LinkedIn Post Generator», Farben `#050705`, Symbolen 192 und 512 aus `branding/app-logo/`.
- [ ] Step 2: `docs/betrieb.md`: Umgebungsvariablen (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `KEY_ENCRYPTION_SECRET`), EU-Region wählen, DNS-Eintrag für die Unteradresse, Migration einspielen. Schritte, die Guy selbst macht, sind als solche markiert.
- [ ] Step 3: Aktualisierung über Git, von Guy gewünscht. `.github/workflows/pruefen.yml`: bei jedem Push und jedem Pull Request `npm ci`, `npm test`, RLS-Tests und Playwright in `web/`. `.github/workflows/ausliefern.yml`: bei Push auf `main`, nur wenn `pruefen` bestanden ist, Datenbank-Migrationen einspielen und die App beim Hosting-Anbieter neu ausliefern. Zugangsdaten liegen als GitHub-Secrets vor, nie im Repository. `docs/betrieb.md` beschreibt, welche Secrets Guy einmalig anlegt und wie man auf den vorherigen Stand zurückgeht.
- [ ] Step 4: Die App zeigt unter «Einstellungen» ihren Stand an: Kurzform des Git-Commits und Datum der Auslieferung, beim Bauen aus der Umgebung gelesen. Test: Die Seite zeigt den Wert aus `NEXT_PUBLIC_APP_STAND`.
- [ ] Step 5: README nachführen: Neuigkeiten, Fahrplan, neue Bilder. Commit.
- [ ] Step 6: Alle Tests laufen lassen: `npm test`, RLS-Tests, Playwright. Erwartet: alles bestanden.
