import { expect, test } from 'vitest';
import { randomBytes } from 'node:crypto';
import { entschluesseln, verschluesseln } from '@/lib/crypto/keybox';

const secret = randomBytes(32).toString('base64');
const klartext = 'sk-ant-api03-geheimer-schluessel-abcd';

test('hin und zurück ergibt den Klartext', () => {
  expect(entschluesseln(verschluesseln(klartext, secret), secret)).toBe(klartext);
});

test('zwei Verschlüsselungen desselben Textes unterscheiden sich', () => {
  expect(verschluesseln(klartext, secret)).not.toBe(verschluesseln(klartext, secret));
});

test('Format ist v1.<iv>.<tag>.<daten> und enthält den Klartext nicht', () => {
  const c = verschluesseln(klartext, secret);
  expect(c.split('.')).toHaveLength(4);
  expect(c.startsWith('v1.')).toBe(true);
  expect(c).not.toContain(klartext);
  expect(c).not.toContain('sk-ant');
});

test('veränderte Chiffre wirft', () => {
  const [v, iv, tag, daten] = verschluesseln(klartext, secret).split('.');
  const kaputt = Buffer.from(daten, 'base64');
  kaputt[0] ^= 1;
  expect(() => entschluesseln([v, iv, tag, kaputt.toString('base64')].join('.'), secret)).toThrow();
  expect(() => entschluesseln('v1.abc', secret)).toThrow();
  expect(() => entschluesseln('v2.' + [iv, tag, daten].join('.'), secret)).toThrow();
});

test('falsches Secret wirft', () => {
  const c = verschluesseln(klartext, secret);
  expect(() => entschluesseln(c, randomBytes(32).toString('base64'))).toThrow();
});

test('Secret mit falscher Länge wird abgelehnt, ohne es in der Meldung zu nennen', () => {
  expect(() => verschluesseln(klartext, 'zukurz')).toThrow(/KEY_ENCRYPTION_SECRET/);
  try { verschluesseln(klartext, 'zukurz'); } catch (e) { expect(String(e)).not.toContain('zukurz'); }
});

test('die Chiffre ist an die Firma gebunden: in einer anderen Firma lässt sie sich nicht entschlüsseln', () => {
  const c = verschluesseln(klartext, secret, 'firma-a');
  expect(entschluesseln(c, secret, 'firma-a')).toBe(klartext);
  expect(() => entschluesseln(c, secret, 'firma-b')).toThrow();
  expect(() => entschluesseln(c, secret)).toThrow();
});
