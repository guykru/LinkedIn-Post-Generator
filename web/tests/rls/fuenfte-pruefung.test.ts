// Befunde der fünften Prüfung vom 28.12.2026: Autopilot nur einmal pro Woche, Themen in der Firma nicht doppelt
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, b1: string, firmaA: string, woche: string;
const THEMEN = JSON.stringify([1, 2, 3].map((n) => ({ titel: 'Thema ' + n, url: 'https://example.com/' + n })));
const beginnen = async (wer: string, w = woche) => (await als(db, wer, () => db.query(`select autopilot_beginnen($1) as neu`, [w]))).rows[0].neu;
const waehlen = async (wer: string, n = 2) => (await als(db, wer, () => db.query(`select autopilot_themen($1, $2::jsonb, $3) as t`, [woche, THEMEN, n]))).rows[0].t;

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  await als(db, b1, () => db.query(`select firma_anlegen('Firma B') as id`));
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'a2@a.example', 'mitglied')`, [firmaA]));
  await als(db, a2, () => db.query(`select einladung_einloesen()`));
  woche = (await db.query(`select date_trunc('week', now() at time zone 'Europe/Zurich')::date::text as w`)).rows[0].w;
});
afterAll(async () => { await db?.end(); });

test('der Lauf einer Woche gelingt jeder Person genau einmal', async () => {
  expect(await beginnen(a1)).toBe(true);
  expect(await beginnen(a1)).toBe(false);
  expect(await beginnen(a2)).toBe(true);
  await expect(beginnen(a1, '2020-01-06')).rejects.toThrow();
  const fremd = await neuerNutzer(db, 'ohne@firma.example');
  await expect(beginnen(fremd)).rejects.toThrow();
});

test('ein Thema geht in der Firma nur einmal weg, andere Firmen sind unabhängig', async () => {
  expect(await waehlen(a1)).toEqual([0, 1]);
  expect(await waehlen(a2)).toEqual([2]);
  expect(await waehlen(a2)).toEqual([]);
  expect(await waehlen(b1)).toEqual([0, 1]);
});

test('Themen mit einem Entwurf in der Firma sind auch vergeben', async () => {
  await db.query(`delete from autopilot_laeufe`);
  await db.query(`insert into entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen, quelle) values ($1, $2, 'thema 1', 'Fachlich', '[]', '[]', null), ($1, $2, 'anders', 'Fachlich', '[]', '[]', '{"url": "https://example.com/2"}')`, [a1, firmaA]);
  expect(await waehlen(a2)).toEqual([2]);
});

test('die Tabelle der Läufe ist direkt nicht erreichbar', async () => {
  await expect(als(db, a1, () => db.query(`select * from autopilot_laeufe`))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`delete from autopilot_laeufe`))).rejects.toThrow();
});
