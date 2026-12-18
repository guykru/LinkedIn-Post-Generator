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

![Drei Varianten mit LinkedIn-Vorschau und Prüfliste](docs/images/varianten.png)

![Bild zum Post im flexunite-Look](docs/images/bild.png)

## Neuigkeiten

| Datum | Was ist neu |
| --- | --- |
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

Die Seite läuft nur innerhalb von Claude, weil sie Claude über die Artifact-Laufzeit aufruft.

## Dokumente

- Konzept: `docs/superpowers/specs/`
- Baupläne: `docs/superpowers/plans/`
