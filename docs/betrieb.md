# Betrieb der Web-App (Stufe 1a)

Die Web-App liegt in `web/`. Sie braucht ein Supabase-Projekt (Datenbank und Anmeldung) und einen Ort, an dem der Container läuft. Beides in der EU.

Schritte mit **Guy** davor macht Guy selbst, weil sie Konten, Zahlungsdaten oder die Firmendomain betreffen.

## Einmalig einrichten

1. **Guy:** Supabase-Projekt anlegen, Region **Frankfurt (eu-central-1)** oder **Zürich (eu-central-2)**. Datenbank-Passwort notieren.
2. **Guy:** In Supabase unter Authentication, URL Configuration die Adresse der App als «Site URL» eintragen, zum Beispiel `https://posts.flexunite.example`, und `https://posts.flexunite.example/auth/bestaetigen` als erlaubte Weiterleitung.
3. **Guy:** Hosting für Container in der EU wählen. Der Anbieter muss ein Abbild aus der GitHub-Registry (`ghcr.io`) starten können und eine Adresse zum Anstossen einer neuen Auslieferung haben (Deploy Hook). Der konkrete Anbieter ist noch offen.
4. **Guy:** DNS-Eintrag für die Unteradresse setzen (CNAME auf die Adresse, die der Hosting-Anbieter nennt).
5. Beim Hosting diese Umgebungsvariable setzen. Sie ist geheim und gehört nicht ins Repository:
   - `KEY_ENCRYPTION_SECRET`: 32 zufällige Bytes in base64, erzeugt mit `openssl rand -base64 32`. Damit werden die KI-Schlüssel der Firmen verschlüsselt. **Geht sie verloren, müssen alle Firmen ihren KI-Schlüssel neu hinterlegen.**
6. **Guy:** In GitHub unter Settings, Secrets and variables, Actions diese Secrets anlegen:

| Secret | Woher |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase, Account, Access Tokens |
| `SUPABASE_PROJECT_REF` | Supabase, Project Settings, General (Reference ID) |
| `SUPABASE_DB_PASSWORD` | das Datenbank-Passwort aus Schritt 1 |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, Project Settings, API (Project URL) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, Project Settings, API (anon public) |
| `DEPLOY_HOOK_URL` | Adresse des Hosting-Anbieters, die eine neue Auslieferung anstösst |

7. In der App anmelden, Firma anlegen, unter «Einstellungen» den KI-Schlüssel von Anthropic hinterlegen und das Monatslimit setzen.
8. **Guy:** Neue Konten einschränken. In Supabase unter Authentication, Hooks den «Before User Created Hook» einschalten, Typ Postgres, Funktion `public.registrierung_pruefen`. Danach kann sich nur noch anmelden, wer eine offene Einladung hat. Ganze Domains ohne Einladung freigeben, zum Beispiel die eigene: im SQL-Editor `insert into public.registrierung_domains (domain) values ('flexunite.ch');`. Solange es noch keine Firma gibt, lässt die Funktion jede Adresse zu, damit die erste Person die Firma anlegen kann.

## Aktualisieren über Git

Ein Push auf `main` genügt:

1. Der Ablauf **Prüfen** (`.github/workflows/pruefen.yml`) lässt alle Tests laufen: Logik, Verschlüsselung, KI-Abläufe, Zugriffsregeln der Datenbank gegen ein echtes Postgres, Oberfläche im Browser.
2. Nur wenn alles besteht, startet **Ausliefern** (`.github/workflows/ausliefern.yml`): Migrationen aus `web/supabase/migrations/` einspielen, Abbild bauen, in die GitHub-Registry legen, Hosting anstossen.
3. Die App zeigt unter «Einstellungen» ganz unten ihren Stand: Kurzform des Commits und Datum der Auslieferung.

Solange die Secrets fehlen, überspringt «Ausliefern» alles und sagt das im Protokoll.

## Nach dem Einspielen von 0009 (Kosten und Themenschloss)

- Jede Firma startet mit einem Monatsbudget von 50 USD für die KI und 40 Hilfsaufrufen pro Person und Tag. Verwalter ändern beides in den Einstellungen unter «Budget und Grenzen». Die Kosten sind aus Tokens und Listenpreisen geschätzt (Preise in `web/lib/ai/model.ts`), massgebend bleibt die Abrechnung in der Anthropic Console. Ändert Anthropic die Preise oder das Modell, die Werte dort nachführen.
- Die Themenliste der Woche lässt sich nur noch mit einem Schloss überschreiben, das der Server aus `KEY_ENCRYPTION_SECRET` ableitet. Bei Firmen, deren Schlüssel vor 0009 hinterlegt wurde, legt die erste Themensuche das Schloss fest. Wer ganz sicher gehen will, lässt den Verwalter den KI-Schlüssel einmal neu hinterlegen: Dann setzt der Server das Schloss selbst. Wird `KEY_ENCRYPTION_SECRET` gewechselt, müssen die Verwalter den Schlüssel ohnehin neu hinterlegen, das Schloss wechselt dabei mit.

## Auf den vorherigen Stand zurück

- **App:** Jedes Abbild liegt zusätzlich unter der Kennung seines Commits in der Registry. Beim Hosting das Abbild des vorherigen Commits wählen, oder den fehlerhaften Commit mit `git revert` zurücknehmen und pushen.
- **Datenbank:** Migrationen laufen nur vorwärts. Eine fehlerhafte Migration wird mit einer neuen Migration korrigiert, nie durch Ändern einer alten Datei.

## Lokal entwickeln

```bash
cd web
cp .env.example .env.local   # Werte eintragen
npm ci
npm run dev
```

Tests:

```bash
npm test            # Logik, Verschlüsselung, KI-Abläufe
npm run test:rls    # Zugriffsregeln, braucht ein lokales Postgres 16 (TEST_DATABASE_URL)
npm run test:e2e    # Oberfläche im Browser gegen nachgebaute Dienste
BILDER=1 npx playwright test bilder   # Bilder fürs README neu aufnehmen
```

## Was noch nicht gegen die echten Dienste geprüft ist

Die Tests laufen gegen ein lokales Postgres und gegen nachgebaute Dienste für Supabase und Anthropic. Vor dem ersten echten Einsatz einmal von Hand prüfen: Anmeldung per E-Mail-Link, Ablehnung einer Adresse ohne Einladung (Hook aus Schritt 8), Schlüssel hinterlegen, einen Post erzeugen, Themensuche.

## main auf GitHub schützen

Das Surface installiert jeden Stand von `main`, dessen Prüflauf grün ist. Damit niemand `main` überschreiben oder löschen kann, einmal auf GitHub unter **Settings → Branches → Add branch protection rule** (oder **Rules → Rulesets**) für `main` einschalten:

- **Require status checks to pass:** die Prüfungen `prototyp-und-server` und `web` aus dem Ablauf «Prüfen».
- **Allow force pushes** und **Allow deletions** ausgeschaltet lassen.

Die Einstellung lässt sich nur im Browser von einem Konto mit Admin-Rechten setzen.
