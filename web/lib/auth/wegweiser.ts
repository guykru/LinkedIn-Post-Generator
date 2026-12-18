// Entscheidet, wohin eine Anfrage umgeleitet wird. Ohne Abhängigkeiten, damit es testbar bleibt.

const OFFEN = ['/anmelden', '/auth/'];

/** Ziel der Umleitung oder null, wenn die Anfrage durchgeht. */
export function umleitung(pfad: string, angemeldet: boolean): string | null {
  const offen = OFFEN.some((p) => pfad === p || pfad.startsWith(p.endsWith('/') ? p : p + '/'));
  if (!angemeldet) return offen ? null : '/anmelden';
  return pfad === '/anmelden' ? '/' : null;
}

/** Nur Pfade der eigenen Seite sind als Rücksprung erlaubt. */
export function sichererRuecksprung(ziel: string | null | undefined): string {
  if (!ziel || !ziel.startsWith('/') || ziel.startsWith('//') || ziel.includes('\\')) return '/';
  return ziel;
}
