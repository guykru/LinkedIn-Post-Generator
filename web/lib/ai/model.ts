// Der Modellname und seine Listenpreise stehen nur hier.
import type { Verbrauch } from './typen';

export const MODELL = 'claude-fable-5-2';

/** Listenpreise von Claude Fable 5.2 in USD. Massgebend ist die Abrechnung in der Anthropic Console. */
export const PREIS_EINGABE_JE_MIO = 8;
export const PREIS_AUSGABE_JE_MIO = 40;
export const PREIS_SUCHE_JE_TAUSEND = 10;

/** Geschätzte Kosten eines Aufrufs in USD, aus Tokens und Listenpreisen. */
export function kostenUsd(v: Verbrauch): number {
  return (v.eingabe * PREIS_EINGABE_JE_MIO + v.ausgabe * PREIS_AUSGABE_JE_MIO) / 1_000_000 + (v.suchen * PREIS_SUCHE_JE_TAUSEND) / 1000;
}
