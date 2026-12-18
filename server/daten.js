// Gemeinsamer Speicher für Firmenprofil, Stilvorlage und Entwürfe. Alle Geräte im Netz sehen dieselben Daten.
import { DatabaseSync } from 'node:sqlite';
import { normEinstellungen } from '../prototype/logic.js';

export const PROFIL = 'firma/profil';
export const EINSTELLUNGEN = 'firma/einstellungen';
export const STIL = 'data/users/lokal/einstellungen';
export const KI = 'einstellungen/ki';
export const ENTWUERFE = 'data/users/lokal/lists/entwuerfe';

const objekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
const nurTexte = (w, felder) => objekt(w) && Object.entries(w).every(([k, v]) => felder.includes(k) && typeof v === 'string');

// Bringt einen Wert vor dem Speichern in Form. Einstellungen behalten nur bekannte Felder mit gültigen Werten.
export const bereinigt = (pfad, wert) => (pfad === EINSTELLUNGEN ? normEinstellungen(wert) : wert);

// Was an dieser Stelle gespeichert werden darf: liefert eine Prüfung für den Inhalt, oder null für unbekannte Pfade
export function pruefungFuer(pfad) {
  if (pfad === PROFIL) return (w) => nurTexte(w, ['was', 'wen', 'tabu']);
  if (pfad === EINSTELLUNGEN) return objekt;
  if (pfad === STIL) return (w) => nurTexte(w, ['stil']);
  if (pfad === KI) return (w) => nurTexte(w, ['gruendlichkeit']) && ['Hoch', 'Mittel', 'Niedrig'].includes(w.gruendlichkeit);
  const id = pfad.startsWith(ENTWUERFE + '/') ? pfad.slice(ENTWUERFE.length + 1) : '';
  if (!/^[\w-]{1,40}$/.test(id)) return null;
  return (w) => objekt(w) && w.id === id && Array.isArray(w.pruefen) && w.pruefen.every((p) => typeof p === 'string')
    && Array.isArray(w.varianten) && w.varianten.length > 0 && w.varianten.every((v) => objekt(v) && typeof v.text === 'string');
}

export function oeffneDaten(datei) {
  const db = new DatabaseSync(datei);
  db.exec('CREATE TABLE IF NOT EXISTS dokumente (pfad TEXT PRIMARY KEY, wert TEXT NOT NULL, geaendert TEXT NOT NULL) STRICT');
  const lies = db.prepare('SELECT wert FROM dokumente WHERE pfad = ?');
  const liste = db.prepare('SELECT wert FROM dokumente WHERE substr(pfad, 1, length(?1)) = ?1');
  const setze = db.prepare('INSERT INTO dokumente VALUES (?, ?, ?) ON CONFLICT (pfad) DO UPDATE SET wert = excluded.wert, geaendert = excluded.geaendert');
  const loesche = db.prepare('DELETE FROM dokumente WHERE pfad = ?');
  db.exec('CREATE TABLE IF NOT EXISTS verbrauch (monat TEXT NOT NULL, modell TEXT NOT NULL, aufrufe INTEGER NOT NULL, eingabe INTEGER NOT NULL, ausgabe INTEGER NOT NULL, PRIMARY KEY (monat, modell)) STRICT');
  const zaehle = db.prepare('INSERT INTO verbrauch VALUES (?, ?, 1, ?, ?) ON CONFLICT (monat, modell) DO UPDATE SET aufrufe = aufrufe + 1, eingabe = eingabe + excluded.eingabe, ausgabe = ausgabe + excluded.ausgabe');
  const verbrauch = db.prepare('SELECT modell, aufrufe, eingabe, ausgabe FROM verbrauch WHERE monat = ?');
  return {
    lies(pfad) { const z = lies.get(pfad); return z ? JSON.parse(z.wert) : null; },
    entwuerfe: () => liste.all(ENTWUERFE + '/').map((z) => JSON.parse(z.wert)),
    setze(pfad, wert) { setze.run(pfad, JSON.stringify(wert), new Date().toISOString()); },
    loesche(pfad) { loesche.run(pfad); },
    zaehle(monat, modell, eingabe, ausgabe) { zaehle.run(monat, modell, Math.round(eingabe) || 0, Math.round(ausgabe) || 0); },
    verbrauch: (monat) => verbrauch.all(monat).map((z) => ({ ...z })),
    schliesse() { db.close(); },
  };
}
