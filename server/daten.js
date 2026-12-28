// Gemeinsamer Speicher für Firmenprofil, Stilvorlage und Entwürfe. Alle Geräte im Netz sehen dieselben Daten.
import { DatabaseSync } from 'node:sqlite';
import { normEinstellungen } from '../prototype/logic.js';

import { EINSTELLUNGEN } from '../prototype/pfade.js';

export { PROFIL, EINSTELLUNGEN, STIL, KI, LISTEN, pruefungFuer } from '../prototype/pfade.js';

// Bringt einen Wert vor dem Speichern in Form. Einstellungen behalten nur bekannte Felder mit gültigen Werten.
export const bereinigt = (pfad, wert) => (pfad === EINSTELLUNGEN ? normEinstellungen(wert) : wert);

export function oeffneDaten(datei) {
  const db = new DatabaseSync(datei);
  db.exec('CREATE TABLE IF NOT EXISTS dokumente (pfad TEXT PRIMARY KEY, wert TEXT NOT NULL, geaendert TEXT NOT NULL) STRICT');
  const lies = db.prepare('SELECT wert FROM dokumente WHERE pfad = ?');
  const liste = db.prepare('SELECT wert FROM dokumente WHERE substr(pfad, 1, length(?1)) = ?1');
  const setze = db.prepare('INSERT INTO dokumente VALUES (?, ?, ?) ON CONFLICT (pfad) DO UPDATE SET wert = excluded.wert, geaendert = excluded.geaendert');
  const legeAn = db.prepare('INSERT INTO dokumente VALUES (?, ?, ?) ON CONFLICT (pfad) DO NOTHING');
  const loesche = db.prepare('DELETE FROM dokumente WHERE pfad = ?');
  db.exec('CREATE TABLE IF NOT EXISTS verbrauch (monat TEXT NOT NULL, modell TEXT NOT NULL, aufrufe INTEGER NOT NULL, eingabe INTEGER NOT NULL, ausgabe INTEGER NOT NULL, PRIMARY KEY (monat, modell)) STRICT');
  const zaehle = db.prepare('INSERT INTO verbrauch VALUES (?, ?, 1, ?, ?) ON CONFLICT (monat, modell) DO UPDATE SET aufrufe = aufrufe + 1, eingabe = eingabe + excluded.eingabe, ausgabe = ausgabe + excluded.ausgabe');
  const verbrauch = db.prepare('SELECT modell, aufrufe, eingabe, ausgabe FROM verbrauch WHERE monat = ?');
  return {
    lies(pfad) { const z = lies.get(pfad); return z ? JSON.parse(z.wert) : null; },
    liste: (pfad) => liste.all(pfad + '/').map((z) => JSON.parse(z.wert)),
    setze(pfad, wert) { setze.run(pfad, JSON.stringify(wert), new Date().toISOString()); },
    // true, wenn es an dieser Stelle noch nichts gab. Von zwei Geräten gelingt es nur einem.
    legeAn: (pfad, wert) => legeAn.run(pfad, JSON.stringify(wert), new Date().toISOString()).changes > 0,
    loesche(pfad) { loesche.run(pfad); },
    zaehle(monat, modell, eingabe, ausgabe) { zaehle.run(monat, modell, Math.round(eingabe) || 0, Math.round(ausgabe) || 0); },
    verbrauch: (monat) => verbrauch.all(monat).map((z) => ({ ...z })),
    schliesse() { db.close(); },
  };
}
