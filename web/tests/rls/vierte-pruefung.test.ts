// Regeln nach der vierten Prüfung vom 20.12.2026 (Befund 7): eigenes Konto löschen.
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, s1: string, firmaA: string, firmaS: string;
const VARIANTEN = JSON.stringify([{ titel: 'A', text: 'a', bildzeile: '' }, { titel: 'B', text: 'b', bildzeile: '' }, { titel: 'C', text: 'c', bildzeile: '' }]);

async function entwurfVon(wer: string, firma: string): Promise<string> {
  const b = (await als(db, wer, () => db.query(`select * from verbrauch_buchen($1)`, [firma]))).rows[0];
  return (await als(db, wer, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', $2::jsonb, '[]'::jsonb, null) as id`, [b.buchung, VARIANTEN]))).rows[0].id;
}
const kostenDerFirma = async (firma: string) => Number((await db.query(`select coalesce(sum(usd), 0) as s from kosten where firma_id = $1`, [firma])).rows[0].s);
const gibtNutzer = async (id: string) => (await db.query(`select 1 from auth.users where id = $1`, [id])).rowCount === 1;

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  s1 = await neuerNutzer(db, 's1@s.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  firmaS = (await als(db, s1, () => db.query(`select firma_anlegen('Allein AG') as id`))).rows[0].id;
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'a2@a.example', 'mitglied')`, [firmaA]));
  await als(db, a2, () => db.query(`select einladung_einloesen()`));
});
afterAll(async () => { await db?.end(); });

test('der letzte Verwalter einer Firma mit weiteren Mitgliedern kann sein Konto nicht löschen', async () => {
  await expect(als(db, a1, () => db.query(`select konto_loeschen()`))).rejects.toThrow(/letzte Verwalter/);
  expect(await gibtNutzer(a1)).toBe(true);
});

test('ein Mitglied löscht sein Konto: Konto und Entwürfe sind weg, die Kosten bleiben der Firma', async () => {
  await entwurfVon(a2, firmaA);
  await als(db, a2, () => db.query(`select kosten_buchen($1, 1000, 1000, 0, 0.5)`, [firmaA]));
  const vorher = await kostenDerFirma(firmaA);
  expect(vorher).toBeGreaterThan(0);
  await als(db, a2, () => db.query(`select konto_loeschen()`));
  expect(await gibtNutzer(a2)).toBe(false);
  expect((await db.query(`select 1 from entwuerfe where user_id = $1`, [a2])).rowCount).toBe(0);
  expect((await db.query(`select 1 from mitglieder where user_id = $1`, [a2])).rowCount).toBe(0);
  // Sonst setzte Löschen und neu Anmelden das Monatsbudget der Firma zurück
  expect(await kostenDerFirma(firmaA)).toBe(vorher);
});

test('wer allein in seiner Firma ist, löscht mit dem Konto auch die Firma', async () => {
  await entwurfVon(s1, firmaS);
  await als(db, s1, () => db.query(`select konto_loeschen()`));
  expect(await gibtNutzer(s1)).toBe(false);
  expect((await db.query(`select 1 from firmen where id = $1`, [firmaS])).rowCount).toBe(0);
  expect(await kostenDerFirma(firmaS)).toBe(0);
});

test('ohne Anmeldung löscht konto_loeschen nichts', async () => {
  await expect(db.query(`set role anon; select konto_loeschen();`)).rejects.toThrow();
  await db.query('reset role');
  expect(await gibtNutzer(a1)).toBe(true);
});
