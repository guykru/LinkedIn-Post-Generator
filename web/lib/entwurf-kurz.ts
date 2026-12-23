import type { Ergebnis, Variante } from '@/lib/post-logic';

/** Was Kalender, Entwurfsliste und Kommentar-Helfer von einem Entwurf brauchen. */
export interface EntwurfKurz {
  id: string; titel: string; ton: string; erstellt: string; varianten: Variante[];
  geplant: string | null; gepostet: boolean; ergebnis: Ergebnis | null; serie: { name: string; nr: number } | null; angebot: string | null;
  saeule: string | null; linkedin_url: string | null; autopilot: string | null;
}
export const ENTWURF_KURZ = 'id, titel, ton, erstellt, varianten, geplant, gepostet, ergebnis, serie, angebot, saeule, linkedin_url, autopilot';

/** Heute in Schweizer Zeit als JJJJ-MM-TT. */
export function heuteZuerich(jetzt = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(jetzt);
}
export const datumText = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });
