# Betrieb mit Docker: Kurzkonzept

**Ziel:** Guy öffnet die App vom Mac aus über einen Link, sie läuft auf seinem Surface und lässt sich über Git aktualisieren.

**Gewählt:** Ein kleiner Node-Server liefert die unveränderte Seite aus `prototype/` aus und stellt ihr `window.claude` bereit. KI-Aufrufe gehen über den Server an Anthropic, der Schlüssel bleibt dort.

**Schlüssel in der App:** Die Einstellungen speichern ihn auf dem Server. Ändern geht nur über einen zweiten Anschluss, den Docker allein auf dem Rechner selbst freigibt (127.0.0.1:8091). Verworfen: Admin-PIN im Netz, weil PIN und Schlüssel über http unverschlüsselt mitlesbar wären.

**Verworfen:** Schlüssel im Browser (für alle im Netz lesbar). Eigene Fassung der Seite für Docker (zwei Stände zu pflegen).

**Speicher:** SQLite (in Node enthalten) im Docker-Volume, gemeinsam für alle Geräte. Es gewinnt die letzte Änderung.

**Nicht enthalten:** Anmeldung, getrennte Daten je Person, Veröffentlichen auf LinkedIn, Zugriff aus dem Internet. Das gehört zu Stufe 1.

**Grenzen:** Kein Login, deshalb Kostenbremse je Stunde, Prüfung von Host und Herkunft, nur im eigenen Netz.
