// Regeln für die Funktionen vom 23.12.2026: Ideen-Box, Säule, Link, Boost und Autopilot-Woche
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, b1: string, firmaA: string;
const VARIANTEN = JSON.stringify([{ titel: 'A', text: 'a', bildzeile: '' }, { titel: 'B', text: 'b', bildzeile: '' }, { titel: 'C', text: 'c', bildzeile: '' }]);

async function entwurfVon(wer: string, firma: string, extra: Record<string, unknown> = {}): Promise<string> {
  const b = (await als(db, wer, () => db.query(`select * from verbrauch_buchen($1)`, [firma]))).rows[0];
  return (await als(db, wer, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', $2::jsonb, '[]'::jsonb, null, $3::jsonb) as id`, [b.buchung, VARIANTEN, JSON.stringify(extra)]))).rows[0].id;
}

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  await als(db, b1, () => db.query(`select firma_anlegen('Firma B') as id`));
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'a2@a.example', 'mitglied')`, [firmaA]));
  await als(db, a2, () => db.query(`select einladung_einloesen()`));
});
afterAll(async () => { await db?.end(); });

test('Ideen sieht und ändert nur, wer sie festgehalten hat', async () => {
  await als(db, a1, () => db.query(`insert into ideen (firma_id, text) values ($1, 'MFA nach Handywechsel')`, [firmaA]));
  expect((await als(db, a1, () => db.query(`select text from ideen`))).rows.map((r) => r.text)).toEqual(['MFA nach Handywechsel']);
  expect((await als(db, a2, () => db.query(`select 1 from ideen`))).rowCount).toBe(0);
  expect((await als(db, b1, () => db.query(`update ideen set verwendet = '2026-12-23'`))).rowCount).toBe(0);
  expect((await als(db, b1, () => db.query(`delete from ideen`))).rowCount).toBe(0);
  await expect(als(db, b1, () => db.query(`insert into ideen (firma_id, text) values ($1, 'fremd')`, [firmaA]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`insert into ideen (firma_id, text, user_id) values ($1, 'für andere', $2)`, [firmaA, a2]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`update ideen set text = 'anders'`))).rejects.toThrow();
  expect((await als(db, a1, () => db.query(`update ideen set verwendet = '2026-12-23'`))).rowCount).toBe(1);
});

test('leere und zu lange Ideen werden abgelehnt, mehr als 200 auch', async () => {
  await expect(als(db, a2, () => db.query(`insert into ideen (firma_id, text) values ($1, '   ')`, [firmaA]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`insert into ideen (firma_id, text) values ($1, repeat('x', 501))`, [firmaA]))).rejects.toThrow();
  await db.query(`insert into ideen (user_id, firma_id, text) select $1, $2, 'Idee ' || n from generate_series(1, 200) n`, [a2, firmaA]);
  await expect(als(db, a2, () => db.query(`insert into ideen (firma_id, text) values ($1, 'eine zu viel')`, [firmaA]))).rejects.toThrow(/200/);
});

test('entwurf_speichern übernimmt Säule, Woche des Autopiloten und Termin, aber nur gültige Werte', async () => {
  const id = await entwurfVon(a1, firmaA, { saeule: 'Hinter den Kulissen', autopilot: '2026-12-21', geplant: '2026-12-23' });
  const z = (await db.query(`select saeule, autopilot::text, geplant::text from entwuerfe where id = $1`, [id])).rows[0];
  expect(z).toEqual({ saeule: 'Hinter den Kulissen', autopilot: '2026-12-21', geplant: '2026-12-23' });
  const id2 = await entwurfVon(a1, firmaA, { saeule: 'Werbung', autopilot: 'morgen' });
  expect((await db.query(`select saeule, autopilot from entwuerfe where id = $1`, [id2])).rows[0]).toEqual({ saeule: null, autopilot: null });
});

test('Säule, Link und Boost ändert die Person selbst, die Woche des Autopiloten nicht', async () => {
  const id = await entwurfVon(a1, firmaA);
  await als(db, a1, () => db.query(`update entwuerfe set saeule = 'Persönlich', linkedin_url = 'https://www.linkedin.com/feed/update/urn:li:activity:7270000000000000001', boost = '["Idee"]' where id = $1`, [id]));
  await expect(als(db, a1, () => db.query(`update entwuerfe set linkedin_url = 'https://boese.example/linkedin.com/' where id = $1`, [id]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`update entwuerfe set saeule = 'Werbung' where id = $1`, [id]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`update entwuerfe set boost = '["1","2","3","4","5"]' where id = $1`, [id]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`update entwuerfe set autopilot = '2026-12-21' where id = $1`, [id]))).rejects.toThrow();
  expect((await als(db, b1, () => db.query(`update entwuerfe set saeule = 'Fachwissen' where id = $1`, [id]))).rowCount).toBe(0);
});

test('wer die Firma verlässt, verliert dort auch seine Ideen', async () => {
  expect((await db.query(`select 1 from ideen where user_id = $1`, [a2])).rowCount).toBeGreaterThan(0);
  await als(db, a2, () => db.query(`select firma_verlassen()`));
  expect((await db.query(`select 1 from ideen where user_id = $1`, [a2])).rowCount).toBe(0);
});
