import { expect, test } from 'vitest';
import { bucheVerbrauch, leererVerbrauch, hatVerbraucht } from '@/lib/ai/antwort';
import { kostenUsd, PREIS_EINGABE_JE_MIO, PREIS_AUSGABE_JE_MIO, PREIS_SUCHE_JE_TAUSEND } from '@/lib/ai/model';

test('Preise von Claude Fable 5.2: 8 USD je Mio. Eingabe, 40 USD je Mio. Ausgabe, 10 USD je 1000 Suchen', () => {
  expect([PREIS_EINGABE_JE_MIO, PREIS_AUSGABE_JE_MIO, PREIS_SUCHE_JE_TAUSEND]).toEqual([8, 40, 10]);
  expect(kostenUsd({ eingabe: 1_000_000, ausgabe: 0, suchen: 0 })).toBeCloseTo(8);
  expect(kostenUsd({ eingabe: 0, ausgabe: 1_000_000, suchen: 0 })).toBeCloseTo(40);
  expect(kostenUsd({ eingabe: 0, ausgabe: 0, suchen: 1000 })).toBeCloseTo(10);
  expect(kostenUsd({ eingabe: 10_000, ausgabe: 2_000, suchen: 3 })).toBeCloseTo(0.08 + 0.08 + 0.03);
  expect(kostenUsd(leererVerbrauch())).toBe(0);
});

test('Verbrauch: Eingabe zählt Cache-Tokens mit, Suchen aus server_tool_use, Fortsetzungen werden summiert', () => {
  const v = leererVerbrauch();
  bucheVerbrauch(v, { input_tokens: 100, cache_creation_input_tokens: 20, cache_read_input_tokens: 5, output_tokens: 300, server_tool_use: { web_search_requests: 2 } });
  bucheVerbrauch(v, { input_tokens: 400, output_tokens: 50, server_tool_use: { web_search_requests: 1 } });
  expect(v).toEqual({ eingabe: 525, ausgabe: 350, suchen: 3 });
  expect(hatVerbraucht(v)).toBe(true);
});

test('Verbrauch bei Abbruch: Ausgabe ist das Grössere aus gemeldeten Tokens und einer Schätzung aus den gestreamten Zeichen', () => {
  const v = leererVerbrauch();
  // Die Schnittstelle meldet output_tokens erst am Ende vollständig
  bucheVerbrauch(v, { input_tokens: 1000, output_tokens: 1 }, 4000);
  expect(v).toEqual({ eingabe: 1000, ausgabe: 1000, suchen: 0 });
  bucheVerbrauch(v, { input_tokens: 0, output_tokens: 900 }, 40);
  expect(v.ausgabe).toBe(1900);
  // Ohne Meldung und ohne Text: nichts verbraucht, etwa bei einem abgewiesenen Schlüssel
  const leer = leererVerbrauch();
  bucheVerbrauch(leer, undefined, 0);
  expect(hatVerbraucht(leer)).toBe(false);
  bucheVerbrauch(leer, null, 9);
  expect(leer).toEqual({ eingabe: 0, ausgabe: 3, suchen: 0 });
});
