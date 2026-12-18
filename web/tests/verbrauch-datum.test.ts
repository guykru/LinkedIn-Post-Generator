import { expect, test } from 'vitest';
import { naechsterMonatsbeginn } from '@/lib/ai/verbrauch-datum';

test('nennt den ersten Tag des nächsten Monats', () => {
  expect(naechsterMonatsbeginn(new Date('2026-12-18T10:00:00Z'))).toBe('1. Januar 2027');
  expect(naechsterMonatsbeginn(new Date('2026-02-28T22:00:00Z'))).toBe('1. März 2026');
  expect(naechsterMonatsbeginn(new Date('2026-02-28T23:30:00Z'))).toBe('1. April 2026');
});
