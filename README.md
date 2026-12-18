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
- **Schweizer Rechtschreibung:** nie ß, immer ss.
- **Eigener Betrieb:** läuft in Claude oder mit Docker auf dem eigenen Rechner.

![Drei Varianten mit LinkedIn-Vorschau und Prüfliste](docs/images/varianten.png)

![Bild zum Post im flexunite-Look](docs/images/bild.png)

## Neuigkeiten

| Datum | Was ist neu |
| --- | --- |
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
| 1 | Gehostete Web-App für Kollegen, auch in Teams und SharePoint, Veröffentlichen auf LinkedIn nach Bestätigung | geplant |
| 2 | Öffnung für fremde Firmen mit eigenem Logo und eigenen Farben | geplant |
| 3 | Eigener Fable-Zugang je Firma | geplant |

## Betrieb mit Docker

Die App läuft auch ausserhalb von Claude, auf einem eigenen Rechner mit Docker. Alle im selben Netz öffnen sie im Browser unter `http://<Rechnername oder IP>:8090`.

```bash
docker compose up -d --build --wait
```

![Einstellungen mit dem Feld für den Anthropic-API-Schlüssel](docs/images/einstellungen.png)

- **Schlüssel eintragen:** auf dem Rechner, auf dem die App läuft, `http://localhost:8091/#einstellungen` öffnen, Schlüssel einfügen, «Prüfen und speichern». Er gilt sofort. Von anderen Geräten im Netz geht das absichtlich nicht, weil die App keine Anmeldung hat. Die Adresse 8091 nie im Netz freigeben.
- **Schlüssel:** Ohne Anthropic-API-Schlüssel startet die App, kann aber keine Posts schreiben und sagt das auch. Der Schlüssel liegt unverschlüsselt im Docker-Volume `daten` auf dem Server und wird nie an den Browser zurückgegeben. Er lässt sich weiterhin auch über `.env` setzen (Vorlage `.env.example`), der in der App gespeicherte hat Vorrang.
- **Kosten:** Jeder KI-Aufruf wird über das Anthropic-Konto abgerechnet. `MAX_PRO_STUNDE` begrenzt die Aufrufe (Vorgabe 60). Setze zusätzlich ein Ausgabenlimit in der Anthropic Console.
- **Zugriff:** Es gibt keine Anmeldung. Wer im selben Netz ist, kann die App benutzen. Nicht ins Internet freigeben.
- **Speicher:** Profil und Entwürfe liegen im Browser des jeweiligen Geräts.

### Aktualisieren

Auf Windows holt ein Befehl den neuesten Stand von `main` und baut die App nur neu, wenn es etwas Neues gibt. Startet die neue Fassung nicht, läuft die alte weiter.

```powershell
powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
```

Mit `automatik-einrichten.ps1` (gleicher Aufruf) richtet Windows eine Aufgabe ein, die das alle 15 Minuten von selbst erledigt. Das Ergebnis des letzten Laufs steht in `aktualisierung.log`.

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
