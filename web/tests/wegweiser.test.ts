import { expect, test } from 'vitest';
import { umleitung, sichererRuecksprung } from '@/lib/auth/wegweiser';

test('Unangemeldete landen auf der Anmeldeseite', () => {
  expect(umleitung('/', false)).toBe('/anmelden');
  expect(umleitung('/entwuerfe', false)).toBe('/anmelden');
  expect(umleitung('/api/post', false)).toBe('/anmelden');
});

test('Anmeldeseite und Rückkehr vom E-Mail-Link sind ohne Anmeldung offen', () => {
  expect(umleitung('/anmelden', false)).toBeNull();
  expect(umleitung('/auth/bestaetigen', false)).toBeNull();
});

test('Angemeldete bleiben, wo sie sind, und sehen die Anmeldeseite nicht mehr', () => {
  expect(umleitung('/entwuerfe', true)).toBeNull();
  expect(umleitung('/anmelden', true)).toBe('/');
});

test('Rücksprung nach der Anmeldung bleibt auf der eigenen Seite', () => {
  expect(sichererRuecksprung('/entwuerfe')).toBe('/entwuerfe');
  expect(sichererRuecksprung('https://boese.example')).toBe('/');
  expect(sichererRuecksprung('//boese.example')).toBe('/');
  expect(sichererRuecksprung('/\\boese.example')).toBe('/');
  expect(sichererRuecksprung(null)).toBe('/');
});
