// Welche Modelle wählbar sind und was sie kosten. Preise in US-Dollar je Million Tokens, Stand November 2026.
// Die Kosten in der App sind eine Schätzung daraus. Massgebend ist die Abrechnung in der Anthropic Console.
export const MODELLE = {
  'claude-fable-5-2': { name: 'Claude Fable 5.2', hinweis: 'am gründlichsten', eingabe: 8, ausgabe: 40, ausweich: true },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', hinweis: 'sehr gut, halber Preis', eingabe: 4, ausgabe: 20, ausweich: true },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5', hinweis: 'schnell und günstig', eingabe: 2, ausgabe: 10, ausweich: true },
  // Haiku kennt kein Ausweichmodell auf dem Server
  'claude-haiku-5-5': { name: 'Claude Haiku 5.5', hinweis: 'am günstigsten, einfachere Texte', eingabe: 0.1, ausgabe: 0.5, ausweich: false },
};
export const STANDARD_MODELL = 'claude-fable-5-2';
export const KI_INTERN = 'intern/ki';

export function kostenUsd(modell, eingabe, ausgabe) {
  const m = MODELLE[modell];
  return m ? (eingabe * m.eingabe + ausgabe * m.ausgabe) / 1_000_000 : 0;
}

// Modell und Monatslimit, wie sie gespeichert sind, mit Vorgaben für alles Fehlende
// Ohne gespeicherten Wert gilt ein Standardlimit, damit ein frisch eingerichteter Schlüssel nicht unbegrenzt kostet.
// Ein bewusst gespeichertes 0 heisst: kein Limit.
export const STANDARD_LIMIT = 20;
export function kiVorgaben(wert) {
  const w = wert && typeof wert === 'object' ? wert : {};
  return { modell: Object.hasOwn(MODELLE, w.modell) ? w.modell : STANDARD_MODELL, monatslimit: Number.isFinite(w.monatslimit) && w.monatslimit >= 0 ? w.monatslimit : STANDARD_LIMIT };
}

export const monatVon = (datum) => datum.toISOString().slice(0, 7);

// Summe eines Monats über alle Modelle
export function monatsstand(zeilen) {
  const s = { aufrufe: 0, eingabe: 0, ausgabe: 0, kosten: 0 };
  for (const z of zeilen) { s.aufrufe += z.aufrufe; s.eingabe += z.eingabe; s.ausgabe += z.ausgabe; s.kosten += kostenUsd(z.modell, z.eingabe, z.ausgabe); }
  s.kosten = Math.round(s.kosten * 10000) / 10000;
  return s;
}
