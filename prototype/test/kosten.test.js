import test from 'node:test';
import assert from 'node:assert/strict';
import { kostenUsd, kiVorgaben, kiWertGueltig, monatVon, tagVon, monatsstand } from '../kosten.js';

test('Monat und Tag gelten nach Schweizer Zeit, auch kurz nach Mitternacht', () => {
  // 31.12. 23:30 Weltzeit ist in der Schweiz schon der 1.1.
  assert.equal(monatVon(new Date('2026-12-31T23:30:00Z')), '2027-01');
  assert.equal(tagVon(new Date('2026-12-31T23:30:00Z')), '2027-01-01');
  // Sommerzeit: 22:30 Weltzeit ist 0:30 am nächsten Tag
  assert.equal(tagVon(new Date('2026-07-31T22:30:00Z')), '2026-08-01');
  assert.equal(monatVon(new Date('2026-12-18T10:00:00Z')), '2026-12');
});

test('Kosten, Vorgaben und Monatsstand', () => {
  assert.equal(kostenUsd('claude-fable-5-2', 1_000_000, 1_000_000), 48);
  assert.deepEqual(kiVorgaben(null), { modell: 'claude-fable-5-2', monatslimit: 20 });
  assert.deepEqual(kiVorgaben({ modell: 'claude-haiku-5-5', monatslimit: 0 }), { modell: 'claude-haiku-5-5', monatslimit: 0 });
  assert.deepEqual(monatsstand([{ modell: 'claude-fable-5-2', aufrufe: 2, eingabe: 2000, ausgabe: 1000 }]), { aufrufe: 2, eingabe: 2000, ausgabe: 1000, kosten: 0.056 });
});

test('nur gültige Werte für Modell und Limit', () => {
  assert.deepEqual(kiWertGueltig({ modell: 'claude-haiku-5-5', monatslimit: 12.345 }), { modell: 'claude-haiku-5-5', monatslimit: 12.35 });
  for (const w of [null, {}, { modell: 'gpt', monatslimit: 5 }, { modell: 'claude-haiku-5-5', monatslimit: -1 }, { modell: 'claude-haiku-5-5', monatslimit: 'viel' }, { modell: 'claude-haiku-5-5', monatslimit: 100001 }]) assert.equal(kiWertGueltig(w), null);
});
