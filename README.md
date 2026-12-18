<img src="branding/app-logo/logo.svg" alt="Logo des LinkedIn Post Generator" width="96">

# LinkedIn Post Generator

Ein Werkzeug, das Technikern hilft, gute LinkedIn-Posts zu schreiben: aus eigenen Stichworten über ein kurzes Interview oder aus aktuellen Themen der Branche. Ton und Branche sind wählbar, zuerst IT. Gestaltet im Look von flexunite.

![Startseite: Stichworte, Ton und Länge wählen](docs/images/start.png)

## Was es kann

- **Interview statt leerem Blatt:** zwei, drei Stichworte eingeben, drei Rückfragen beantworten, drei Varianten bekommen.
- **Aktuelle Themen:** Claude sucht im Netz nach frischen Themen der Branche und schreibt dazu einen Entwurf mit Quelle.
- **Bild zu jedem Post:** quadratisches Bild mit flexunite-Logo, flexunite-Farben und der Kernaussage als Schlagzeile.
- **Ehrlichkeitsbremse:** keine erfundenen Zahlen, Kunden oder Zitate, dazu eine Prüfliste unter jedem Entwurf.
- **Firmenprofil und eigener Stil:** einmal hinterlegen, jeder Post passt danach zur Firma und zur Person.
- **In Microsoft Teams:** als SharePoint-App in der linken Leiste, ohne eigenen Server. Jede Person hinterlegt ihren eigenen Anthropic-Schlüssel, Profil und Entwürfe liegen in ihrem OneDrive und bleiben bei Updates erhalten ([Anleitung](docs/teams.md)).
- **Schweizer Rechtschreibung:** nie ß, immer ss.
- **Eigener Betrieb:** läuft in Claude oder mit Docker auf dem eigenen Rechner, dort mit wählbarer Gründlichkeit.
- **Web-App für die Firma (im Bau):** Anmeldung per E-Mail-Link, ein KI-Schlüssel pro Firma, den der Verwalter einmal hinterlegt, Monatslimit pro Person, Entwürfe und Stilvorlage pro Person, Mitglieder einladen.

![Drei Varianten mit LinkedIn-Vorschau und Prüfliste](docs/images/varianten.png)

![Bild zum Post im flexunite-Look](docs/images/bild.png)

![SharePoint-App in Teams: Neuer Post mit Tipps und letzten Entwürfen](docs/images/teams-start.png)

![SharePoint-App: eigener Schlüssel, Daten im OneDrive](docs/images/teams-einstellungen.png)

## Neuigkeiten

| Datum | Was ist neu |
| --- | --- |
| 18.12.2026 | Neuer Post nutzt breite Bildschirme: rechts Tipps für gute Stichworte und die letzten Entwürfe, Rückfragen nebeneinander. In Teams erscheint das Logo nur noch einmal im Kopf |
| 18.12.2026 | SharePoint-App für Microsoft Teams: in der linken Leiste anheftbar, eigener Anthropic-Schlüssel pro Person, Daten im eigenen OneDrive, kein Server nötig. Anleitung in [docs/teams.md](docs/teams.md) |
| 18.12.2026 | Beim Betrieb mit Docker: Gründlichkeit von Claude unter «Einstellungen» wählbar, Standard ist Hoch |
| 18.12.2026 | Beim Betrieb mit Docker: Firmenprofil und Entwürfe liegen zentral auf dem Server, alle Geräte sehen dieselben Daten |
| 18.12.2026 | Beim Betrieb mit Docker: laufende und neueste Version unter «Einstellungen», mit Update-Knopf |
| 18.12.2026 | Neue Gestaltung für Prototyp und Web-App: ruhigere Schrift, gruppierte Eingaben, schmale Seitenleiste, bessere Darstellung auf dem Handy |
| 18.12.2026 | Web-App (Stufe 1a) gebaut: Anmeldung, Firmen mit Verwalter und Mitgliedern, verschlüsselter KI-Schlüssel pro Firma, Monatslimit pro Person, Auslieferung über Git. Noch nicht gehostet |
| 18.12.2026 | Beim Betrieb mit Docker: Anthropic-API-Schlüssel direkt in der App unter «Einstellungen» hinterlegen |
| 18.12.2026 | Läuft mit Docker auf dem eigenen Rechner, im ganzen Netz erreichbar, und aktualisiert sich selbst über Git |
| 18.12.2026 | Eigenes App-Logo: das flexunite-X in einer Sprechblase |
| 18.12.2026 | Bild zu jedem Post mit Logo und Farben von flexunite, mit Download |
| 18.12.2026 | Schweizer Rechtschreibung: Oberfläche und Posts ohne ß |
| 18.12.2026 | Prototyp (Stufe 0) läuft direkt in Claude: Interview, drei Varianten, aktuelle Themen, Firmenprofil, Entwürfe |
| 18.12.2026 | Konzept und klickbare Mockups erstellt |

## Stand und Fahrplan

| Stufe | Inhalt | Stand |
| --- | --- | --- |
| 0 | Prototyp als Seite direkt in Claude | fertig, liegt in `prototype/` |
| 1a | Web-App für Kollegen: Anmeldung, Firmenschlüssel, Monatslimit, Auslieferung über Git | gebaut und getestet, liegt in `web/`, Hosting steht noch aus |
| 1b | Anmeldung mit Microsoft-Konto, Teams und SharePoint | SharePoint-App für Teams gebaut (`spfx/`), im Mandanten bereitgestellt, zuerst nur für Guy |
| 1c | Veröffentlichen auf LinkedIn nach Bestätigung | geplant |
| 2 | Öffnung für fremde Firmen mit eigenem Logo und eigenen Farben | geplant |
| 3 | Eigener Fable-Zugang je Firma | geplant |

## Betrieb mit Docker

Die App läuft auch ausserhalb von Claude, auf einem eigenen Rechner mit Docker. Alle im selben Netz öffnen sie im Browser unter `http://<Rechnername oder IP>:8090`.

```bash
docker compose up -d --build --wait
```

![Einstellungen mit API-Schlüssel, Gründlichkeit und Version](docs/images/einstellungen.png)

- **Schlüssel eintragen:** auf dem Rechner, auf dem die App läuft, `http://localhost:8091/#einstellungen` öffnen, Schlüssel einfügen, «Prüfen und speichern». Er gilt sofort. Von anderen Geräten im Netz geht das absichtlich nicht, weil die App keine Anmeldung hat. Die Adresse 8091 nie im Netz freigeben.
- **Schlüssel:** Ohne Anthropic-API-Schlüssel startet die App, kann aber keine Posts schreiben und sagt das auch. Der Schlüssel liegt unverschlüsselt im Docker-Volume `daten` auf dem Server und wird nie an den Browser zurückgegeben. Er lässt sich weiterhin auch über `.env` setzen (Vorlage `.env.example`), der in der App gespeicherte hat Vorrang.
- **Kosten:** Jeder KI-Aufruf wird über das Anthropic-Konto abgerechnet. `MAX_PRO_STUNDE` begrenzt die Aufrufe (Vorgabe 60). Setze zusätzlich ein Ausgabenlimit in der Anthropic Console.
- **Gründlichkeit:** Unter «Einstellungen» lässt sich wählen, wie lange Claude nachdenkt, bevor es Posts schreibt oder überarbeitet: Hoch (Standard), Mittel oder Niedrig. Die Wahl gilt für alle Geräte, jeder im Netz kann sie ändern. Je ein gemessener Testpost mit Rückfragen kostete rund 55 US-Cent mit Hoch und 22 US-Cent mit Mittel.
- **Zugriff:** Es gibt keine Anmeldung. Wer im selben Netz ist, kann die App benutzen. Nicht ins Internet freigeben.
- **Speicher:** Profil, Stilvorlage und Entwürfe liegen in einer SQLite-Datenbank im Docker-Volume `daten` und überstehen Updates. Alle Geräte im Netz sehen und ändern dieselben Daten. Was vorher nur im Browser lag, übernimmt die App beim ersten Öffnen auf dem jeweiligen Gerät. `docker compose down -v` löscht das Volume samt Schlüssel, Profil und Entwürfen.

### Aktualisieren

Unter «Einstellungen» zeigt die App die laufende Version, die neueste auf GitHub und was dazwischen neu ist. Auf dem Rechner, auf dem sie läuft, startet dort (`http://localhost:8091/#einstellungen`) ein Knopf das Update. Andere Geräte im Netz sehen die Version, können aber kein Update auslösen.

Einmalig einrichten, auf Windows:

```powershell
powershell -ExecutionPolicy Bypass -File automatik-einrichten.ps1
```

Das legt zwei geplante Aufgaben an: alle 15 Minuten ein Update, und jede Minute ein kurzer Blick, ob der Knopf gedrückt wurde. Beide laufen nur, solange der Benutzer angemeldet ist. Der Container selbst bekommt keinen Zugriff auf Docker oder Git, er legt nur die leere Datei `betrieb/anfrage` ab.

Von Hand geht es auch. Ein Befehl holt den neuesten Stand von `main` und baut die App nur neu, wenn es etwas Neues gibt. Startet die neue Fassung nicht, läuft die alte weiter.

```powershell
powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
```

Das Ergebnis des letzten Laufs steht in `aktualisierung.log`.

## Web-App (Stufe 1a)

`web/` enthält die Web-App für die ganze Firma: Next.js, Supabase (Datenbank und Anmeldung in der EU), Anthropic-API mit dem Modell `claude-fable-5-2`.

![Web-App: neuer Post mit Stichworten, Ton, Länge und Branche](docs/images/web-start.png)

![Web-App: drei Varianten mit Vorschau, Bild zum Post und Prüfliste](docs/images/web-varianten.png)

![Web-App: Einstellungen für Verwalter mit KI-Schlüssel, Monatslimit, Verbrauch und Einladungen](docs/images/web-einstellungen.png)

<img src="docs/images/web-mobil.png" alt="Web-App auf dem Handy" width="300">

- **Ein KI-Schlüssel pro Firma:** Der Verwalter hinterlegt ihn einmal. Er wird mit AES-256-GCM verschlüsselt gespeichert, verlässt den Server nie und wird nie wieder angezeigt.
- **Monatslimit pro Person:** Vorgabe 30 Posts. Rückfragen, bis zu fünf Überarbeitungen je Entwurf und die Themensuche zählen nicht.
- **Getrennte Daten:** Zugriffsregeln in der Datenbank sorgen dafür, dass niemand Entwürfe anderer Personen oder Daten anderer Firmen sieht.
- **Aktualisierung über Git:** Ein Push auf `main` lässt alle Tests laufen und liefert danach neu aus.

Einrichtung, Secrets und Tests stehen in [docs/betrieb.md](docs/betrieb.md).

## Prototyp

`prototype/` enthält eine Claude-Artifact-Seite ohne Build-Schritt:

- `logic.js`: reine Funktionen, die Aufträge an die KI bauen und Antworten prüfen
- `app.js`: Oberfläche, Aufrufe an Claude, Speicherung, Bild zum Post
- `index.html`, `style.css`: Seite und Gestaltung

Tests laufen mit Node 20 oder neuer:

```bash
cd prototype
node --test test/logic.test.js
```

In Claude ruft die Seite Claude über die Artifact-Laufzeit auf. Beim Betrieb mit Docker übernimmt das der kleine Server in `server/`, die Dateien in `prototype/` bleiben dieselben. Tests des Servers: `cd server && npm ci && npm test`.

## Dokumente

- Konzept: `docs/superpowers/specs/`
- Baupläne: `docs/superpowers/plans/`
