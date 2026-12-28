// Welche Daten die App speichert und in welcher Form. Gemeinsam für den Server (Docker) und die SharePoint-App.
import { IDEEN_ANZAHL, IDEE_MAX } from './logic.js';

export const PROFIL = 'firma/profil';
export const EINSTELLUNGEN = 'firma/einstellungen';
export const STIL = 'data/users/lokal/einstellungen';
export const KI = 'einstellungen/ki';
export const ENTWUERFE = 'data/users/lokal/lists/entwuerfe';
// Jede Idee einzeln, damit zwei Geräte sich nicht überschreiben. IDEEN ist die frühere Ablage als eine Liste.
export const IDEEN_LISTE = 'data/users/lokal/lists/ideen';
export const IDEEN = 'data/users/lokal/ideen';
// Ein Eintrag je Woche, sobald der Wochenstart-Autopilot begonnen hat
export const AUTOPILOT = 'data/users/lokal/lists/autopilot';
export const LISTEN = [ENTWUERFE, IDEEN_LISTE];
export { IDEEN_ANZAHL };

const KENNUNG = /^[\w-]{1,40}$/;
const objekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
const nurTexte = (w, felder) => objekt(w) && Object.entries(w).every(([k, v]) => felder.includes(k) && typeof v === 'string');

// Was an dieser Stelle gespeichert werden darf: liefert eine Prüfung für den Inhalt, oder null für unbekannte Pfade
export function pruefungFuer(pfad) {
  if (pfad === PROFIL) return (w) => nurTexte(w, ['was', 'wen', 'tabu']);
  if (pfad === EINSTELLUNGEN) return objekt;
  if (pfad === STIL) return (w) => nurTexte(w, ['stil']);
  if (pfad === IDEEN) return (w) => objekt(w) && Object.keys(w).length === 1 && Array.isArray(w.ideen) && w.ideen.length <= IDEEN_ANZAHL
    && w.ideen.every((i) => objekt(i) && ['id', 'text', 'erstellt'].every((k) => typeof i[k] === 'string') && (i.verwendet === undefined || typeof i.verwendet === 'string'));
  if (pfad === KI) return (w) => nurTexte(w, ['gruendlichkeit']) && ['Hoch', 'Mittel', 'Niedrig'].includes(w.gruendlichkeit);
  const woche = pfad.startsWith(AUTOPILOT + '/') ? pfad.slice(AUTOPILOT.length + 1) : '';
  if (woche) return /^\d{4}-\d{2}-\d{2}$/.test(woche) ? (w) => nurTexte(w, ['woche', 'zeit']) && w.woche === woche : null;
  const idee = pfad.startsWith(IDEEN_LISTE + '/') ? pfad.slice(IDEEN_LISTE.length + 1) : '';
  if (idee) return KENNUNG.test(idee) ? (w) => nurTexte(w, ['id', 'text', 'erstellt', 'verwendet']) && w.id === idee
    && typeof w.text === 'string' && w.text.length <= 2 * IDEE_MAX && typeof w.erstellt === 'string' : null;
  const id = pfad.startsWith(ENTWUERFE + '/') ? pfad.slice(ENTWUERFE.length + 1) : '';
  if (!KENNUNG.test(id)) return null;
  return (w) => objekt(w) && w.id === id && Array.isArray(w.pruefen) && w.pruefen.every((p) => typeof p === 'string')
    && Array.isArray(w.varianten) && w.varianten.length > 0 && w.varianten.every((v) => objekt(v) && typeof v.text === 'string');
}
