// Gemeinsamer Speicher für Firmenprofil, Stilvorlage und Entwürfe. Alle Geräte im Netz sehen dieselben Daten.
import { DatabaseSync } from 'node:sqlite';

import { ENTWUERFE } from '../prototype/pfade.js';

export { PROFIL, STIL, KI, ENTWUERFE, pruefungFuer } from '../prototype/pfade.js';

export function oeffneDaten(datei) {
  const db = new DatabaseSync(datei);
  db.exec('CREATE TABLE IF NOT EXISTS dokumente (pfad TEXT PRIMARY KEY, wert TEXT NOT NULL, geaendert TEXT NOT NULL) STRICT');
  const lies = db.prepare('SELECT wert FROM dokumente WHERE pfad = ?');
  const liste = db.prepare('SELECT wert FROM dokumente WHERE substr(pfad, 1, length(?1)) = ?1');
  const setze = db.prepare('INSERT INTO dokumente VALUES (?, ?, ?) ON CONFLICT (pfad) DO UPDATE SET wert = excluded.wert, geaendert = excluded.geaendert');
  const loesche = db.prepare('DELETE FROM dokumente WHERE pfad = ?');
  return {
    lies(pfad) { const z = lies.get(pfad); return z ? JSON.parse(z.wert) : null; },
    entwuerfe: () => liste.all(ENTWUERFE + '/').map((z) => JSON.parse(z.wert)),
    setze(pfad, wert) { setze.run(pfad, JSON.stringify(wert), new Date().toISOString()); },
    loesche(pfad) { loesche.run(pfad); },
    schliesse() { db.close(); },
  };
}
