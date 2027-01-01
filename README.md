<img src="branding/app-logo/logo.svg" alt="Logo des LinkedIn Post Generator" width="96">

# LinkedIn Post Generator

Ein Werkzeug, das Technikern hilft, gute LinkedIn-Posts zu schreiben: aus eigenen Stichworten über ein kurzes Interview oder aus aktuellen Themen der Branche. Ton und Branche sind wählbar, zuerst IT. Gestaltet im Look von flexunite.

![Startseite: Stichworte, Ton und Länge wählen](docs/images/start.png)

## Was es kann

- **Interview statt leerem Blatt:** zwei, drei Stichworte eingeben, drei Rückfragen beantworten, drei Varianten bekommen.
- **Aktuelle Themen:** Claude sucht im Netz nach frischen Themen der Branche und schreibt dazu einen Entwurf mit Quelle. Gezeigt werden nur Themen, deren Link die Websuche wirklich geliefert hat, ein abgeschriebener oder erfundener Link fällt weg. Das Suchgebiet lässt sich eingrenzen, zum Beispiel auf Sicherheit, Microsoft 365 oder einen eigenen Begriff wie «Backup». «Alles» sucht quer durch die Branche.
- **Bild zu jedem Post:** quadratisches Bild mit flexunite-Logo, flexunite-Farben und der Kernaussage als Schlagzeile.
- **Hook-Check:** Die App benotet den ersten Satz von 1 bis 10 und schlägt drei stärkere Einstiege vor, jeden mit der Note, die der Post damit bekäme. Ein Klick ersetzt nur die erste Zeile und zeigt die neue Note.
- **Karussell-PDF:** Aus einem Post werden fünf bis sieben Folien im flexunite-Look, als PDF zum Hochladen in LinkedIn. Titel und Texte lassen sich vorher anpassen.
- **Posts, die Anfragen bringen:** Ziel «Anfragen gewinnen» wählen, ein hinterlegtes Angebot aussuchen (zum Beispiel eine Checkliste oder ein Kurz-Check), und der Post endet mit einem klaren Kontaktweg. Standard ist ein Stichwort im Kommentar, möglich sind auch Direktnachricht, Buchungslink oder E-Mail. Die App erfindet kein Angebot.
- **In LinkedIn öffnen:** Ein Knopf öffnet das Beitragsfenster von LinkedIn mit dem Text und legt ihn zusätzlich in die Zwischenablage. Dort Bild anhängen und posten oder als Entwurf speichern. Die App veröffentlicht nichts selbst.
- **Zeichenzahl:** Unter der Vorschau steht, wie lang der Post ist. Über 3000 Zeichen, der Grenze von LinkedIn, warnt die App.
- **Aus Ticket oder Notiz zum Post:** Ticket, Störungsnotiz oder Changelog einfügen, Claude macht daraus eine Geschichte ohne Kundennamen, Rechnernamen und Ticketnummern. Die App warnt bei jedem Post, wenn Mail-Adressen, IP-Adressen, interne Rechnernamen oder Ticketnummern im Text stehen, auch bei Posts aus Stichworten. Eigene Angaben der Firma wie die Kontaktadresse und öffentliche Kennungen wie CVE-Nummern gelten nicht als vertraulich.
- **Serien:** Wiederkehrende Formate wie «Tech-Tipp der Woche» mit gleichem Aufbau, Zeile auf dem Bild und automatischer Folgennummer. Gezählt werden nur gepostete Folgen.
- **Redaktionskalender:** Entwürfe auf die nächsten vier Wochen verteilen, die besten Tage sind markiert, Erinnerungen als Kalenderdatei für Outlook. Ein eigenes Datum gilt ab heute und erst, wenn es fertig eingegeben ist.
- **Kommentar-Helfer:** Kommentar hineinkopieren, drei Antworten zur Auswahl bekommen. Enthält der Kommentar euer Stichwort als ganzes Wort, gibt es die passende Direktnachricht dazu, mit dem Angebot des gewählten Posts. Die App liest und schreibt nichts auf LinkedIn.
- **Lernkurve:** Reaktionen und Kommentare zu geposteten Entwürfen eintragen. Neue Posts orientieren sich an den stärksten.
- **Ideen-Box:** Einfälle aus dem Alltag sofort festhalten, mit einem Klick wird daraus ein Post. Verwendete Ideen wandern nach unten.
- **Einsprechen statt tippen:** Stichworte und Notizen per Mikrofon diktieren, in Edge und Chrome (auch in Teams). Wo der Browser es nicht kann, sagt die App das.
- **Kollegen-Boost:** Nach dem Posten den Link eintragen, die App schlägt vier Ideen für Kommentare vor, mit Lücken in eckigen Klammern für die eigene Erfahrung. Ein Knopf teilt Link und Ideen in Teams. Die App erfindet keine Erlebnisse.
- **Zahlen von LinkedIn einlesen:** Den Export aus LinkedIn (Excel oder CSV) hochladen. Die App ordnet die Zahlen über den Link oder den Tag den Entwürfen zu und lernt daraus, statt dass man sie abtippt.
- **Themen-Mix:** Jeder Post gehört zu einer Themensäule (Fachwissen, Hinter den Kulissen, Persönlich, Angebot). Der Kalender zeigt die Mischung und warnt, wenn zu viel Werbung hintereinander kommt.
- **Eigenes Foto im Bild:** Ein Foto vom Team oder Serverraum als Hintergrund, mit flexunite-Rahmen, Logo und Schlagzeile darüber.
- **Wochenstart-Autopilot:** Eingeschaltet schreibt die App beim ersten Öffnen der Woche zwei Entwürfe, zuerst aus der Ideen-Box, sonst aus aktuellen Themen, und plant sie ein. Von selbst läuft er nur einmal pro Woche, ein Knopf startet ihn erneut. Dazu eine Montags-Erinnerung für Outlook. Nichts wird ohne Durchlesen veröffentlicht.
- **Einstellungen für den Schreibstil:** Vorgaben für Ton und Länge, Emojis (keine, wenige, viele), Anzahl Hashtags (feste Firmen-Hashtags kommen zuerst und zählen mit), feste Firmen-Hashtags und eine feste Schlusszeile wie «Mehr auf flexunite.ch».
- **Klingt nicht nach KI:** Die Aufträge an Claude verbieten die typischen Muster (Gedankenstriche, Floskeln, Dreierlisten aus Gewohnheit, Emoji-Listen) und gewichten die eigene Stilvorlage stärker. Unter jedem Entwurf zeigt die Prüfung «Klingt das nach KI?» verdächtige Stellen und schreibt sie auf Wunsch um. Eine Garantie gegen Erkennungsprogramme ist das nicht.
- **Sprache und Wörter:** Posts auf Deutsch, Englisch oder zweisprachig, Du- oder Sie-Form, verbotene Wörter mit Warnung im Ergebnis, Lieblingsbegriffe der Firma.
- **Bildvorlage:** Akzentfarbe, Hintergrund, Platz des Logos und Schrift für Bild und Karussell, mit Vorschau.
- **Datensicherung:** Profil, Stilvorlage, Einstellungen, Entwürfe und Ideen als Datei herunterladen und wieder einspielen.
- **Ehrlichkeitsbremse:** keine erfundenen Zahlen, Kunden oder Zitate, dazu eine Prüfliste unter jedem Entwurf.
- **Firmenprofil und eigener Stil:** einmal hinterlegen, jeder Post passt danach zur Firma und zur Person.
- **In Microsoft Teams:** als SharePoint-App in der linken Leiste, ohne eigenen Server. Jede Person hinterlegt ihren eigenen Anthropic-Schlüssel (verschlüsselt, je Gerät eine eigene Kopie, auf jedem Gerät einmal eingeben, danach gilt er auf allen), Profil und Entwürfe liegen in ihrem OneDrive und bleiben bei Updates erhalten. Mit Kostenanzeige, Modellwahl und Monatslimit ([Anleitung](docs/teams.md)).
- **Kosten im Griff:** In jeder Version stehen die geschätzten KI-Kosten des Monats in US-Dollar unter «Einstellungen», mit einer Grenze, ab der die App nicht mehr schreibt: Monatslimit pro Rechner (Docker) oder Person (Teams), Monatsbudget pro Firma (Web-App).
- **Schweizer Rechtschreibung:** nie ß, immer ss.
- **Eigener Betrieb:** läuft in Claude oder mit Docker auf dem eigenen Rechner, dort mit wählbarer Gründlichkeit.
- **Web-App für die Firma (gebaut, noch nicht gehostet):** dieselben Funktionen wie oben, dazu Anmeldung per E-Mail-Link, ein KI-Schlüssel pro Firma, den der Verwalter einmal hinterlegt, Monatsbudget in US-Dollar für die Firma, Monatslimit pro Person und einstellbares Tageslimit für Hilfsaufrufe, Entwürfe und Stilvorlage pro Person, Mitglieder einladen. Jede Person kann ihre Daten als Datei herunterladen und ihr Konto löschen. Lehnt Claude Fable 5.2 eine Anfrage ab, springt ein Ausweichmodell ein, wie in den anderen Versionen. Schreibvorgaben, Serien, Angebote und Bildvorlage gelten für die ganze Firma.

![Drei Varianten mit LinkedIn-Vorschau und Prüfliste](docs/images/varianten.png)

![Bild zum Post im flexunite-Look](docs/images/bild.png)

![SharePoint-App in Teams: Neuer Post mit Tipps und letzten Entwürfen](docs/images/teams-start.png)

![SharePoint-App: eigener Schlüssel, Daten im OneDrive](docs/images/teams-einstellungen.png)

<img src="docs/images/hook.png" alt="Hook-Check: Note für den ersten Satz und drei stärkere Einstiege mit eigener Note" width="560">

<img src="docs/images/karussell.png" alt="Karussell mit fünf Folien im flexunite-Look, als PDF" width="560">

![Aktuelle Themen mit Suchgebiet](docs/images/themen.png)

![Redaktionskalender mit den nächsten vier Wochen](docs/images/kalender.png)

![Kommentar-Helfer mit drei Antworten und Direktnachricht](docs/images/kommentare.png)

![Ideen-Box mit offenen und verwendeten Ideen](docs/images/ideen.png)

<img src="docs/images/boost.png" alt="Kollegen-Boost: Link zum Post, vier Ideen für Kommentare, In Teams teilen" width="380">

![Bild zum Post mit eigenem Foto als Hintergrund](docs/images/foto.png)

![Meine Entwürfe: Zahlen aus dem LinkedIn-Export eingelesen](docs/images/zahlen.png)

<img src="docs/images/wochenstart.png" alt="Wochenstart: zwei Entwürfe liegen bereit und sind eingeplant" width="560">

## Neuigkeiten

| Datum | Was ist neu |
| --- | --- |
| 01.01.2027 | Vier Befunde der sechsten Prüfung behoben. **Docker, Teams, Prototyp:** «Überarbeiten» schreibt das Ergebnis immer in die Variante, bei der es gestartet wurde, auch wenn man währenddessen einen anderen Entwurf öffnet. **Alle Versionen:** Das Einlesen des LinkedIn-Exports überschreibt von Hand eingetragene Aufrufe nicht mehr mit 0; Hashtags stehen sicher nur einmal am Ende und nie mehr als erlaubt, auch wenn die KI sie vor die Signatur oder ans Ende der letzten Textzeile schreibt; die Warnung vor Vertraulichem hält «COVID-19», «HTTP-500» oder «IT-2027» nicht mehr für Ticketnummern. Teams-Paket 1.5.1.0. |
| 28.12.2026 | Die 14 neuen Befunde der fünften Prüfung behoben. **Alle Versionen:** Die Vorschau zeigt die **Zahl der Zeichen** und warnt ab 3000, der Grenze von LinkedIn; lange zweisprachige Posts werden beim Überarbeiten nicht mehr abgeschnitten; Überarbeiten behält Angebot, Kontaktweg und Stilvorlage; der Wochenstart-Autopilot läuft von selbst nur einmal pro Woche und nimmt kein Thema doppelt; eine Idee gilt nur als verwendet, wenn der Post wirklich daraus entstand. **Docker und Teams:** Ideen gehen nicht mehr verloren, wenn zwei Geräte offen sind oder das Speichern scheitert, die Datensicherung enthält die Ideen-Box, das Mikrofon geht beim Seitenwechsel aus. **Teams:** Paket 1.5.1.0 und Teams-Manifest 1.2.0 mit Mikrofon-Berechtigung. **Web-App:** Kollegen einer Firma bekommen verschiedene Themen (Migration `0012_fuenfte_pruefung.sql`) |
| 23.12.2026 | Sieben neue Funktionen in allen Versionen: **Ideen-Box** für Einfälle zwischendurch, **Einsprechen** von Stichworten und Notizen, **Kollegen-Boost** mit Kommentar-Ideen und Teilen in Teams, **Zahlen aus dem LinkedIn-Export** einlesen (Excel oder CSV), **Themen-Mix** mit Themensäulen im Kalender, **eigenes Foto** als Hintergrund des Bilds, **Wochenstart-Autopilot** mit zwei eingeplanten Entwürfen und Montags-Erinnerung. Teams-Paket 1.4.0.0, Web-App mit Migration `0011_ideen_und_wochenstart.sql` |
| 20.12.2026 | Alle Befunde der vierten Prüfung behoben. **Teams-App:** Der Anthropic-Schlüssel gilt jetzt auf mehreren Geräten zugleich, jedes Gerät hat seine eigene verschlüsselte Kopie (Paket 1.3.2.0). **Alle Versionen:** Aktuelle Themen nur noch mit Links, die die Websuche wirklich geliefert hat; die Warnung vor Vertraulichem gilt für jeden Post, ohne Fehlalarm bei CVE-Nummern und eigenen Kontaktangaben. **Docker:** Die PIN-Seite zeigt beim ersten Öffnen keine Warnung mehr und sagt richtig, dass die Daten auf dem Server liegen. **Web-App:** Ausweichmodell, wenn Claude Fable 5.2 ablehnt, eigene Daten herunterladen und Konto löschen unter «Einstellungen», die Grenze von fünf Überarbeitungen lässt sich nicht mehr an der App vorbei zurücksetzen (Migration `0010_vierte_pruefung.sql`) |
| 18.12.2026 | Teams-App: Der Anthropic-Schlüssel liegt jetzt verschlüsselt im OneDrive (AES-256-GCM). Entschlüsseln kann ihn nur Teams auf dem Gerät, auf dem er eingegeben wurde, auf einem neuen Gerät gibt man ihn einmal neu ein. Ein früher lesbar gespeicherter Schlüssel wird beim nächsten Öffnen verschlüsselt |
| 18.12.2026 | Alle Befunde der zweiten unabhängigen Prüfung behoben. **Teams-App:** Kostenbremse wie mit Docker (Verbrauch, Modellwahl, Monatslimit mit Standard 20 US-Dollar), ehrlicher Hinweis, dass der Schlüssel unverschlüsselt im OneDrive liegt, lädt auch mehr als 200 Entwürfe und überspringt eine beschädigte Datei, nur noch in Teams statt auch auf SharePoint-Seiten. **Web-App:** Monatsbudget in US-Dollar pro Firma (Standard 50), geschätzte KI-Kosten pro Firma und Person, Tageslimit der Hilfsaufrufe einstellbar, Claude denkt bei Posts mittel und bei Hilfen wenig nach, gleichzeitige Änderungen an einem Entwurf gehen nicht mehr verloren, Entwürfe entfernter Mitglieder werden gelöscht, die Themenliste der Woche ist gegen Überschreiben geschützt. **Docker:** abgebrochene Aufrufe zählen mit der schon geschriebenen Antwort, PIN-Sperre zusätzlich für alle Geräte zusammen. **Überall:** Einstellungen in aufklappbaren Abschnitten, Schrift kommt mit der App statt von Google, Datum und Monat nach Schweizer Zeit, verbotene Wörter melden «Art» nicht mehr bei «Artikel» |
| 18.12.2026 | In Teams füllt jetzt jede Seite die ganze Fläche |
| 18.12.2026 | Breite Bildschirme besser genutzt: «Neuer Post» mit Tipps und letzten Entwürfen rechts, Rückfragen nebeneinander, Einstellungen in zwei Spalten, Kalender und Kommentar-Helfer breiter. Die Teams-App hat jetzt alle neuen Funktionen (Hook-Check, Karussell, Kalender, Kommentar-Helfer, Serien, Anfragen, Datensicherung), Logo nur noch einmal im Kopf |
| 18.12.2026 | SharePoint-App für Microsoft Teams: in der linken Leiste anheftbar, eigener Anthropic-Schlüssel pro Person, Daten im eigenen OneDrive, kein Server nötig. Anleitung in [docs/teams.md](docs/teams.md) |
| 18.12.2026 | Alle Befunde der unabhängigen Prüfung behoben. Web-App: Rückfragen, Themensuche, Hook-Check, Karussell, Kommentare und Überarbeiten zählen gegen ein Tageslimit von 40 pro Person, Themen werden je Suchgebiet eine Woche lang zwischengespeichert, lange Antworten kommen vollständig an, strenge Sicherheitsregeln für den Browser, neue Konten nur mit Einladung. Beide Versionen: Kalender plant erst beim Verlassen des Datumsfelds, Kommentar-Helfer erkennt das Stichwort nur als ganzes Wort und nennt das richtige Angebot, feste Hashtags zählen zur erlaubten Zahl, Folgennummern zählen nur Gepostetes |
| 18.12.2026 | Kosten besser im Griff: Beim Betrieb mit Docker zählen auch abgebrochene KI-Aufrufe, ohne eigenes Monatslimit gelten 20 US-Dollar, andere Geräte im Netz brauchen immer eine PIN, und falsche PINs sperren nur das eine Gerät. Das Surface installiert nur Stände, deren Prüfung auf GitHub bestanden ist |
| 18.12.2026 | Web-App hat jetzt alle Funktionen der Docker-Version: Hook-Check mit Noten, Karussell-PDF, Posts aus Ticket oder Notiz, Posts für Anfragen mit Angeboten und Kontaktweg, Serien, Redaktionskalender mit Outlook-Erinnerungen, Kommentar-Helfer und Lernkurve. Bildvorlage, Serien und Angebote legt der Verwalter pro Firma fest |
| 18.12.2026 | Aktuelle Themen mit Suchgebiet: alles durchsuchen wie bisher oder gezielt nach Sicherheit, Microsoft 365, Citrix, Cloud, Netzwerk, KI oder einem eigenen Begriff |
| 18.12.2026 | Web-App: Schreibvorgaben pro Firma (Ton, Länge, Sprache, Anrede, Emojis, Hashtags, Schlusszeile, verbotene Wörter), Knopf «In LinkedIn öffnen» und die Prüfung «Klingt das nach KI?». Die Web-App nutzt jetzt dieselbe Logik wie die Docker-Version |
| 18.12.2026 | Hook-Check: Jeder vorgeschlagene Einstieg zeigt, auf wie viele Punkte der Post damit käme. Gezeigt werden nur Einstiege, die besser sind als der jetzige. Nach «Übernehmen» steht die neue Note oben, und eine neue Prüfung misst mit demselben Massstab |
| 18.12.2026 | Knopf «In LinkedIn öffnen»: öffnet das Beitragsfenster mit dem Text, dort Bild anhängen und posten oder als Entwurf speichern |
| 18.12.2026 | Posts, die Anfragen bringen: Ziel «Anfragen gewinnen» mit eigenen Angeboten und Kontaktweg, Standard ist ein Stichwort im Kommentar |
| 18.12.2026 | Redaktionskalender mit Erinnerungen für Outlook, Kommentar-Helfer, Serien, Posts aus Ticket oder Notiz und Lernkurve aus den eigenen Ergebnissen |
| 18.12.2026 | Posts klingen natürlicher: Regeln gegen typische KI-Muster und die Prüfung «Klingt das nach KI?» mit Umschreiben auf Knopfdruck |
| 18.12.2026 | Mehr Einstellungen: Sprache und Anrede, verbotene Wörter und Lieblingsbegriffe, Bildvorlage, Datensicherung. Mit Docker zusätzlich Modellwahl, Monatslimit mit Verbrauchsanzeige und Zugriffsschutz mit PIN |
| 18.12.2026 | Hook-Check für den ersten Satz, Karussell-PDF aus jedem Post, Einstellungen für Emojis, Hashtags und feste Schlusszeile |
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
| 1a | Web-App für Kollegen: Anmeldung, Firmenschlüssel, Monatslimit, Auslieferung über Git, Schreibvorgaben pro Firma | gebaut, getestet und fünfmal unabhängig geprüft (alle Befunde der Prüfungen vom 18.12. und die neuen vom 20.12. und 28.12. behoben; die Befunde der Sicherheitsprüfung vom 19.12. bleiben bewusst offen), liegt in `web/`, Hosting steht noch aus. Hat alle Funktionen der Docker-Version, auch die sieben vom 23.12., ausser Datensicherung als Datei und PIN (dort übernimmt die Anmeldung) |
| 1b | Anmeldung mit Microsoft-Konto, Teams und SharePoint | SharePoint-App für Teams gebaut (`spfx/`, Paket 1.5.1.0 mit Ideen-Box, Kollegen-Boost und Wochenstart, Kostenbremse und verschlüsseltem Schlüssel für mehrere Geräte), im Mandanten bereitgestellt und seit dem 19.12. für alle freigegeben |
| 1c | Veröffentlichen auf LinkedIn nach Bestätigung | geplant |
| 2 | Öffnung für fremde Firmen mit eigenem Logo und eigenen Farben | geplant |
| 3 | Eigener Fable-Zugang je Firma | geplant |

## Betrieb mit Docker

Die App läuft auch ausserhalb von Claude, auf einem eigenen Rechner mit Docker. Alle im selben Netz öffnen sie im Browser unter `http://<Rechnername oder IP>:8090`.

```bash
docker compose up -d --build --wait
```

![Einstellungen: Vorgaben, Emojis, Hashtags, Sprache, Wörter und Bildvorlage](docs/images/einstellungen.png)

- **Schlüssel eintragen:** auf dem Rechner, auf dem die App läuft, `http://localhost:8091/#einstellungen` öffnen, Schlüssel einfügen, «Prüfen und speichern». Er gilt sofort. Von anderen Geräten im Netz geht das absichtlich nicht, weil die App keine Anmeldung hat. Die Adresse 8091 nie im Netz freigeben.
- **Schlüssel:** Ohne Anthropic-API-Schlüssel startet die App, kann aber keine Posts schreiben und sagt das auch. Der Schlüssel liegt unverschlüsselt im Docker-Volume `daten` auf dem Server und wird nie an den Browser zurückgegeben. Er lässt sich weiterhin auch über `.env` setzen (Vorlage `.env.example`), der in der App gespeicherte hat Vorrang.
- **Modell und Kosten:** Unter «Einstellungen» stehen der geschätzte Verbrauch des laufenden Monats, die Modellwahl (Claude Fable 5.2, Opus 5.5, Sonnet 5.5 oder Haiku 5.5) und ein Monatslimit in US-Dollar (ohne eigene Angabe 20 US-Dollar, 0 heisst kein Limit). Auch abgebrochene Aufrufe werden gezählt, mit dem Teil der Antwort, der schon geschrieben war. Ist es erreicht, schreibt die App bis zum Monatsende nicht mehr. Modell und Limit lassen sich nur auf dem Rechner selbst ändern (`http://localhost:8091`). Die Kosten sind aus Tokens und Listenpreisen geschätzt, ohne Gebühren für die Websuche. `MAX_PRO_STUNDE` begrenzt zusätzlich die Aufrufe (Vorgabe 60). Setze trotzdem ein Ausgabenlimit in der Anthropic Console.

  <img src="docs/images/kosten.png" alt="Modell und Kosten: Verbrauch im Monat, Modellwahl und Monatslimit" width="560">
- **Gründlichkeit:** Unter «Einstellungen» lässt sich wählen, wie lange Claude nachdenkt, bevor es Posts schreibt oder überarbeitet: Hoch (Standard), Mittel oder Niedrig. Die Wahl gilt für alle Geräte, jeder im Netz kann sie ändern. Je ein gemessener Testpost mit Rückfragen kostete rund 55 US-Cent mit Hoch und 22 US-Cent mit Mittel.
- **Zugriff:** Andere Geräte im Netz können die App erst nutzen, wenn auf dem Rechner selbst unter «Einstellungen» eine PIN aus 4 bis 12 Ziffern festgelegt ist. So kann niemand im Netz den Schlüssel auf deine Kosten verwenden. Die Geräte fragen dann nach der PIN, 30 Tage lang einmal pro Browser. Nach fünf falschen Versuchen ist für dieses eine Gerät 15 Minuten Pause, jede weitere Sperre dauert doppelt so lang. Zusätzlich gilt für alle Geräte zusammen: höchstens 30 Fehlversuche pro Stunde. Das schützt auch, wenn Docker Desktop alle Geräte mit derselben Adresse zeigt. Eine PIN mit 6 oder mehr Ziffern ist darum sicherer. Ist die PIN-Datei beschädigt, bleibt das Netz gesperrt, bis eine neue PIN gesetzt ist. Die PIN hält Neugierige fern, die Verbindung bleibt unverschlüsselt. Nicht ins Internet freigeben.

  <img src="docs/images/pin.png" alt="PIN-Seite für andere Geräte im Netz: Feld für die PIN und Knopf Entsperren" width="560">
- **Speicher:** Profil, Stilvorlage, Einstellungen und Entwürfe liegen in einer SQLite-Datenbank im Docker-Volume `daten` und überstehen Updates. Alle Geräte im Netz sehen und ändern dieselben Daten. Was vorher nur im Browser lag, übernimmt die App beim ersten Öffnen auf dem jeweiligen Gerät. `docker compose down -v` löscht das Volume samt Schlüssel, Profil und Entwürfen.

### Aktualisieren

Unter «Einstellungen» zeigt die App die laufende Version, die neueste auf GitHub und was dazwischen neu ist. Auf dem Rechner, auf dem sie läuft, startet dort (`http://localhost:8091/#einstellungen`) ein Knopf das Update. Andere Geräte im Netz sehen die Version, können aber kein Update auslösen.

Einmalig einrichten, auf Windows:

```powershell
powershell -ExecutionPolicy Bypass -File automatik-einrichten.ps1
```

Das legt zwei geplante Aufgaben an: alle 15 Minuten ein Update, und jede Minute ein kurzer Blick, ob der Knopf gedrückt wurde. Beide laufen nur, solange der Benutzer angemeldet ist. Der Container selbst bekommt keinen Zugriff auf Docker oder Git, er legt nur die leere Datei `betrieb/anfrage` ab. Installiert wird nur ein Stand von main, bei dem der Ablauf «Prüfen» auf GitHub bestanden hat. Ein neuerer, noch ungeprüfter Stand wartet, bis seine Prüfung grün ist.

Von Hand geht es auch. Ein Befehl holt den neuesten Stand von `main` und baut die App nur neu, wenn es etwas Neues gibt. Startet die neue Fassung nicht, läuft die alte weiter.

```powershell
powershell -ExecutionPolicy Bypass -File aktualisieren.ps1
```

Das Ergebnis des letzten Laufs steht in `aktualisierung.log`.

## Web-App (Stufe 1a)

`web/` enthält die Web-App für die ganze Firma: Next.js, Supabase (Datenbank und Anmeldung in der EU), Anthropic-API mit dem Modell `claude-fable-5-2`.

![Web-App: neuer Post mit Stichworten, Ton, Länge und Branche](docs/images/web-start.png)

![Web-App: drei Varianten mit Vorschau, Bild zum Post und Prüfliste](docs/images/web-varianten.png)

![Web-App: Hook-Check mit Note und besserem Einstieg](docs/images/web-hook.png)

![Web-App: Redaktionskalender mit geplanten Entwürfen](docs/images/web-kalender.png)

![Web-App: Kommentar-Helfer mit Antworten und Direktnachricht](docs/images/web-kommentare.png)

![Web-App: Meine Entwürfe mit Lernkurve und Ergebnissen](docs/images/web-entwuerfe.png)

![Web-App: Einstellungen für Verwalter in aufklappbaren Abschnitten, mit Kosten des Monats, Budget, Schlüssel, Verbrauch, Einladungen sowie Meine Daten und Konto](docs/images/web-einstellungen.png)

<img src="docs/images/web-mobil.png" alt="Web-App auf dem Handy" width="300">

- **Ein KI-Schlüssel pro Firma:** Der Verwalter hinterlegt ihn einmal. Er wird mit AES-256-GCM verschlüsselt gespeichert, verlässt den Server nie und wird nie wieder angezeigt.
- **Monatsbudget pro Firma:** Der Verwalter legt fest, wie viele US-Dollar die KI im Monat kosten darf (Vorgabe 50). Jeder Aufruf wird mit Tokens und Websuchen geschätzt und gebucht, auch ein fehlgeschlagener. Ist das Budget erreicht, schreibt niemand mehr, bis der Verwalter es erhöht oder der Monat wechselt. Die Seite zeigt die Kosten pro Firma und Person.
- **Monatslimit pro Person:** Vorgabe 30 Posts. Dazu ein Tageslimit von Hilfsaufrufen pro Person (Vorgabe 40, vom Verwalter einstellbar) für Rückfragen, Themensuche, Hook-Check, Karussell, Kommentar-Helfer und Überarbeiten (bis zu fünf je Entwurf, eine gescheiterte zählt nicht). Die Themen der Woche werden je Suchgebiet einmal gesucht und dann für die ganze Firma gespeichert.
- **Nur mit Einladung:** Neue Konten entstehen nur mit einer offenen Einladung oder für freigegebene Domains (Einrichtung in [docs/betrieb.md](docs/betrieb.md)). Wer aus einer Firma entfernt wird, sieht deren Entwürfe nicht mehr.
- **Strenge Sicherheitsregeln im Browser:** Eine Content-Security-Policy mit Nonce lässt nur die Skripte der App laufen.
- **Planen und lernen:** Termine, «gepostet» und die Ergebnisse speichert jede Person für ihre eigenen Entwürfe. Serie, Angebot und Herkunft eines Entwurfs kann niemand nachträglich ändern.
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
node --test test/*.test.js
```

In Claude ruft die Seite Claude über die Artifact-Laufzeit auf. Beim Betrieb mit Docker übernimmt das der kleine Server in `server/`, die Dateien in `prototype/` bleiben dieselben. Tests des Servers: `cd server && npm ci && npm test`.

## Dokumente

- Konzept: `docs/superpowers/specs/`
- Baupläne: `docs/superpowers/plans/`
