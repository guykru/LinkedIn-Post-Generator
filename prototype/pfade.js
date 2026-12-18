// Welche Daten die App speichert und in welcher Form. Gemeinsam für den Server (Docker) und die SharePoint-App.
export const PROFIL = 'firma/profil';
export const EINSTELLUNGEN = 'firma/einstellungen';
export const STIL = 'data/users/lokal/einstellungen';
export const KI = 'einstellungen/ki';
export const ENTWUERFE = 'data/users/lokal/lists/entwuerfe';

const objekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);
const nurTexte = (w, felder) => objekt(w) && Object.entries(w).every(([k, v]) => felder.includes(k) && typeof v === 'string');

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
