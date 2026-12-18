# Regeln für dieses Repository

- **README aktuell halten:** Bei jeder sichtbaren Änderung an der App im selben Commit das `README.md` nachführen: eine neue Zeile oben in der Tabelle «Neuigkeiten» (Datum, was ist neu), die Liste «Was es kann» und die Tabelle «Stand und Fahrplan» anpassen, und die Bilder in `docs/images/` neu aufnehmen, wenn sich die Oberfläche geändert hat.
- **Rechtschreibung:** Schweizer Schreibweise, nie ß, immer ss. Gilt für Oberfläche, erzeugte Posts, README und Dokumente.
- **Sprache:** Oberfläche, Dokumente und Commit-Nachrichten auf Deutsch.
- **Gestaltung:** flexunite-Look, fast schwarzer Grund, Hellgrün `#8FDC3C` als einzige Akzentfarbe, Schrift Schibsted Grotesk, eckige Knoten aus dem Logo als Motiv.
- **Ehrlichkeit:** Die App darf keine Zahlen, Kunden, Namen oder Zitate erfinden. Diese Regel in den Aufträgen an die KI nie abschwächen.
- **Tests:** Logik testgetrieben entwickeln. Vor jedem Commit `cd prototype && node --test test/logic.test.js`, bei Änderungen an `server/` auch `cd server && npm ci && npm test`, bei Änderungen an `web/` auch `cd web && npm test && npm run test:rls && npm run test:e2e`, bei Änderungen an `spfx/` oder `prototype/` auch `cd spfx && npm test && npm run build`.
- **Gestaltung an einer Stelle:** `web/app/globals.css` und `prototype/style.css` sind dieselbe Datei. Änderungen immer in beide übernehmen.
