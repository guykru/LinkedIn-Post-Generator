# Neue Funktionen und Einstellungen: Bauplan

**Ziel:** Alle Ideen aus Guys Liste vom 18.12.2026 bauen: sieben Funktionen und neun Einstellungen, zuerst in der Surface-Version (`prototype/` und `server/`), danach in der Web-App (`web/`).

**Architektur:** Die Logik bleibt in reinen Funktionen in `prototype/logic.js` (Aufträge bauen, Antworten prüfen, PDF, Kalender), testgetrieben. Die Oberfläche in `prototype/app.js` ruft sie auf. Einstellungen sind ein Objekt, das der Server unter `firma/einstellungen` in SQLite hält; ohne Server liegt es im Browser. Kalendertermin, Serie und Ergebnis eines Posts sind Felder am Entwurf. Der Server bekommt Modellwahl, Verbrauch, Monatslimit und PIN.

**Technik:** JavaScript ohne Build-Schritt, Node-Tests, SQLite (`node:sqlite`), Anthropic SDK. Keine neue Abhängigkeit: Das PDF schreibt die App selbst aus JPEG-Seiten.

**Vorlage:** Guys Liste im Projekt-Chat, Auftrag «alles bauen».

## Feste Regeln

- Ehrlichkeitsregel in jedem Auftrag an die KI, nie abgeschwächt.
- Nie ß, immer ss. Oberfläche und Commits auf Deutsch.
- flexunite-Look, `prototype/style.css` und `web/app/globals.css` bleiben dieselbe Datei.
- Nichts wird automatisch auf LinkedIn veröffentlicht. Der Kommentar-Helfer arbeitet nur mit eingefügtem Text.
- Vorgaben der Einstellungen ergeben das bisherige Verhalten. Einzige Ausnahme: «keine Emojis» gilt jetzt auch im Ton Lustig.
- README mit Neuigkeiten und Bildern in jedem sichtbaren Commit.

## Worauf bei der Prüfung zu achten ist

1. Alte Entwürfe ohne die neuen Felder öffnen sich weiter ohne Fehler.
2. Einstellungen mit unbekannten oder kaputten Werten fallen auf die Vorgabe zurück (`normEinstellungen`).
3. Eine KI-Antwort mit fehlenden Feldern (Hook-Check, Folien, Antworten) gibt eine verständliche Meldung, keinen Absturz.
4. PIN: falsche Versuche werden gebremst, die Verwaltungsadresse auf dem Rechner bleibt immer erreichbar.
5. Import einer fremden oder beschädigten Sicherung ändert nichts.

## Etappe 1: Top 3

**Dateien:** `prototype/logic.js`, `prototype/test/logic.test.js`, `prototype/app.js`, `prototype/style.css`, `web/app/globals.css`, `server/daten.js`, `server/test/daten.test.js`, `README.md`, `docs/images/`

- [ ] `VORGABE_EINSTELLUNGEN`, `normEinstellungen(wert)`: Felder `ton`, `laenge`, `branche`, `emojis` (`keine` | `wenige` | `viele`, Vorgabe `keine`), `hashtagZahl` (0 bis 5, Vorgabe 3), `hashtagsFest`, `signatur`.
- [ ] `handwerk(e)` ersetzt die feste Handwerksliste. Alle Aufträge nehmen `einstellungen` entgegen.
- [ ] `mitSignatur(text, signatur)`: fügt die Signatur vor der Hashtag-Zeile ein, wenn sie fehlt.
- [ ] Hook-Check: `hookVon(text)`, `mitNeuemHook(text, hook)`, `buildHookPrompt({ text, profil, einstellungen })`, `parseHook(value)` liefert `{ note, urteil, vorschlaege[3] }`.
- [ ] Karussell: `buildCarouselPrompt({ text, einstellungen })`, `parseSlides(value)` liefert 4 bis 8 Folien `{ titel, text }`, `baueBilderPdf(seiten)` liefert `Uint8Array` aus JPEG-Seiten.
- [ ] Server: Pfad `firma/einstellungen` speicherbar, nur bekannte Felder.
- [ ] Oberfläche: Einstellungen für alle sichtbar, Hook-Karte und Karussell-Karte beim Ergebnis.

## Etappe 2: weitere Einstellungen

- [ ] Sprache (`Deutsch` | `Englisch` | `Beides`) und Anrede (`Du` | `Sie`), verbotene Wörter mit `findeVerbotene(text, liste)`, Lieblingsbegriffe.
- [ ] Bildvorlage: Akzentfarbe, Grundfarbe, Logo-Position, Schrift.
- [ ] Sicherung: `baueSicherung(daten)`, `leseSicherung(text)`, Export und Import in der Oberfläche.
- [ ] Server: Modell aus den Einstellungen (nur bekannte Modelle), Verbrauch je Monat in SQLite, Monatslimit, `GET /api/verbrauch`.
- [ ] Server: PIN (`server/pin.js`), Anmeldung mit Cookie, Bremse nach fünf falschen Versuchen, Setzen nur über die Verwaltungsadresse.

## Etappe 3: weitere Funktionen

- [ ] Aus Ticket oder Notiz: `buildPostPrompt` mit `notiz`, ohne Rückfragen, Namen und Kennungen bleiben draussen.
- [ ] Serien: Liste in den Einstellungen, Serie am Entwurf, Band mit Serienname und Nummer auf dem Bild.
- [ ] Redaktionskalender: `naechsteTermine(heute, belegt, anzahl)` (Di bis Do, 08:00), `baueIcs(termine)` mit Erinnerung, Kalenderansicht.
- [ ] Kommentar-Helfer: `buildReplyPrompt({ kommentar, post, profil, einstellungen })`, `parseReplies(value)`.
- [ ] Lernkurve: Ergebnis am Entwurf (`reaktionen`, `kommentare`, `aufrufe`, gepostete Variante), `besteBeispiele(entwuerfe, anzahl)` fliesst in `buildPostPrompt`.

## Etappe 4: Web-App

- [ ] `web/lib/post-logic` auf den Stand von `prototype/logic.js` bringen, Tests übernehmen.
- [ ] Migration für Einstellungen pro Firma und die neuen Felder am Entwurf, Zugriffsregeln, RLS-Tests.
- [ ] KI-Routen und Oberfläche für Hook-Check, Karussell, Ticket, Serien, Kalender, Kommentar-Helfer, Lernkurve, Sicherung.
- [ ] Modellwahl und Verbrauch gibt es dort schon als Monatslimit pro Person; PIN entfällt, weil die Web-App eine Anmeldung hat.
