# LinkedIn Post Generator

Ein Werkzeug, das Technikern hilft, gute LinkedIn-Posts zu schreiben: aus eigenen Stichworten über ein kurzes Interview oder aus aktuellen Themen der Branche. Ton und Branche sind wählbar, zuerst IT. Gestaltet im Look von flexunite.

## Stand

| Stufe | Inhalt | Stand |
| --- | --- | --- |
| 0 | Prototyp als Seite direkt in Claude | gebaut, liegt in `prototype/` |
| 1 | Gehostete Web-App für Kollegen, auch in Teams und SharePoint | geplant |
| 2 | Öffnung für fremde Firmen | geplant |
| 3 | Eigener Fable-Zugang je Firma | geplant |

## Prototyp

`prototype/` enthält eine Claude-Artifact-Seite ohne Build-Schritt:

- `logic.js`: reine Funktionen, die Aufträge an die KI bauen und Antworten prüfen
- `app.js`: Oberfläche, Aufrufe an Claude, Speicherung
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
