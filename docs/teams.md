# Als App in Microsoft Teams

Der LinkedIn Post Generator lässt sich als persönliche App in Teams anheften. Teams zeigt sie als Tab, der die App auf dem eigenen Rechner (Betrieb mit Docker) lädt. Die Dateien dafür liegen in `teams/`.

## Was nötig ist

- **HTTPS mit gültigem Zertifikat:** Teams lädt nur Seiten über HTTPS. Die Docker-Version spricht nur http.
- **Kein offener Zugang aus dem Internet:** Die Docker-Version hat keine Anmeldung, dahinter liegt der eigene Anthropic-Schlüssel. Deshalb läuft der Weg über ein privates Netz mit [Tailscale](https://tailscale.com): nur die eigenen Geräte erreichen die App.
- **Einbetten erlauben:** Mit `TEAMS=1` erlaubt die App, dass Teams (und nur Teams) die Startseite einbettet. Die Einstellungen mit dem Schlüssel bleiben auf dem Rechner selbst und lassen sich nie einbetten.

## 1. HTTPS mit Tailscale auf dem Rechner mit Docker

1. Tailscale auf dem Rechner mit Docker und auf allen Geräten installieren, auf denen Teams die App zeigen soll, und mit demselben Konto anmelden.
2. In der Tailscale-Verwaltung unter **DNS** MagicDNS und **HTTPS Certificates** einschalten.
3. Auf dem Rechner mit Docker in PowerShell:

   ```powershell
   tailscale serve --bg 8090
   tailscale serve status
   ```

   `status` zeigt die Adresse, etwa `https://surface-laptop.tail1234.ts.net`.
4. In der Datei `.env` neben `docker-compose.yml` den Namen freigeben und Teams erlauben, dann neu starten:

   ```
   HOSTS=surface-laptop,surface-laptop.local,surface-laptop.tail1234.ts.net
   TEAMS=1
   ```

   ```powershell
   docker compose up -d --build --wait
   ```
5. Die Adresse im Browser öffnen: Die App muss erscheinen.

## 2. Teams-Paket bauen

```powershell
.\teams\paket-bauen.ps1 -Adresse surface-laptop.tail1234.ts.net
```

Das erzeugt `teams/linkedin-post-generator-teams.zip` mit Manifest und App-Logo.

## 3. Nur für eine Person bereitstellen und anheften

Im [Teams Admin Center](https://admin.teams.microsoft.com) mit einem Konto, das Teams verwalten darf:

1. **Teams-Apps → Apps verwalten → Neue App hochladen:** das ZIP wählen.
2. **Teams-Apps → Berechtigungsrichtlinien** (oder bei app-zentrierter Verwaltung die App selbst unter **Benutzer und Gruppen**): die App nur für die gewünschte Person freigeben.
3. **Teams-Apps → Einrichtungsrichtlinien → Hinzufügen:** eine neue Richtlinie, etwa «LinkedIn Post nur Guy». Unter **Angeheftete Apps** dieselben Apps wie in der globalen Richtlinie aufnehmen und den LinkedIn Post Generator an die gewünschte Stelle schieben, zum Beispiel als 8. direkt nach «Meet». Speichern.
4. Die Richtlinie unter **Benutzer verwalten** nur dieser Person zuweisen.

Teams übernimmt die Richtlinie nach einigen Stunden, spätestens nach 24 Stunden. Abmelden und neu anmelden kann es beschleunigen.

## Datenschutz und Nutzung

Die App läuft auf dem eigenen Rechner. Texte gehen zum Schreiben an Anthropic (Claude), sonst an niemanden. Teams sieht nur, dass der Tab geöffnet wird. Die App erfindet keine Zahlen, Kunden, Namen oder Zitate.

## Grenzen

- Der Rechner mit Docker muss laufen, sonst zeigt der Tab einen Fehler.
- Auf dem Handy erscheint die App nur mit eingeschaltetem Tailscale.
- Die Einstellungen (API-Schlüssel, Update) gehen in Teams nicht, nur direkt auf dem Rechner unter `http://localhost:8091`.
