# Prototyp Stufe 0: Bauplan

**Ziel:** Benutzbarer LinkedIn-Post-Generator als Seite direkt in Claude, um Ton, Qualität und Ablauf zu testen.

**Aufbau:** Eine Claude-Artifact-Seite aus vier Dateien. `logic.js` enthält alle reinen Funktionen (Aufträge an die KI bauen, Antworten prüfen) und ist mit `node --test` getestet. `app.js` zeichnet die Oberfläche und ruft Claude über die Seitenfunktion `sample` auf. Speicherung über `db` (Firmenprofil geteilt, Stil und Entwürfe privat pro Person), mit Rückfall auf den Browser-Speicher.

**Technik:** HTML, CSS, JavaScript-Module ohne Build. Modell `claude-fable-5-2`. Websuche für aktuelle Themen.

**Konzept:** https://claude.ai/artifact/KeEChLCYencj2VuMf54xnM

## Regeln für alle Aufgaben
- Oberfläche und Posts auf Deutsch, flexunite-Look (#8FDC3C auf fast Schwarz, Schibsted Grotesk).
- Keine erfundenen Zahlen, Kunden, Zitate. Prüfliste unter jedem Entwurf.
- Kopieren statt posten.
- Texte der KI und aus dem Netz nie als HTML einsetzen, Links nur mit https.

## Worauf beim Prüfen zu achten ist
- KI liefert kein gültiges JSON oder weniger als drei Varianten: verständliche Meldung, nichts stürzt ab.
- Leere Stichworte: Knopf startet nicht, Hinweis erscheint.
- Quelle ohne https-Adresse: wird als Text ohne Link gezeigt.
- Kein Zugriff auf Claude oder Speicher: Seite bleibt bedienbar und sagt, was fehlt.
- Sehr lange Eingaben: werden auf 4000 Zeichen gekürzt, bevor sie an die KI gehen.

## Aufgaben
1. `logic.js` testgetrieben: `buildQuestionsPrompt`, `parseQuestions`, `buildPostPrompt`, `parseVariants`, `buildTopicsPrompt`, `parseTopics`, `buildRefinePrompt`, `safeUrl`, `clip`.
2. `index.html`, `style.css`, `app.js`: Neuer Post (Stichworte, Rückfragen, Varianten), Aktuelle Themen, Meine Entwürfe, Firmenprofil.
3. Veröffentlichen, Fähigkeiten `sample` (mit Websuche), `db`, `user` anmelden, Ergebnis ansehen.
