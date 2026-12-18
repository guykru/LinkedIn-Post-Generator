// Sicht einer Person, die mit ihrem eigenen Zugang direkt gegen die Datenbank arbeitet, an der App vorbei.
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, b1: string, c1: string, firmaA: string;

const buchen = (wer: string, firma: string) => als(db, wer, () => db.query(`select * from verbrauch_buchen($1)`, [firma])).then((r) => r.rows[0]);
const stand = (wer: string) => als(db, wer, () => db.query(`select posts from mein_stand()`)).then((r) => r.rows[0].posts);
const VARIANTEN = JSON.stringify([{ titel: 'A', text: 'a', bildzeile: '' }, { titel: 'B', text: 'b', bildzeile: '' }, { titel: 'C', text: 'c', bildzeile: '' }]);

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  c1 = await neuerNutzer(db, 'c1@c.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  await als(db, b1, () => db.query(`select firma_anlegen('Firma B')`));
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'a2@a.example', 'mitglied')`, [firmaA]));
  await als(db, a2, () => db.query(`select einladung_einloesen()`));
  await als(db, a1, () => db.query(`select limit_setzen(2)`));
});
afterAll(async () => { await db?.end(); });

test('eine Buchung lässt sich nur mit ihrer Kennung zurücknehmen, und nur einmal', async () => {
  const eins = await buchen(a2, firmaA);
  expect(eins.erlaubt).toBe(true);
  expect(eins.buchung).toMatch(/^[0-9a-f-]{36}$/);
  const zwei = await buchen(a2, firmaA);
  expect((await buchen(a2, firmaA)).erlaubt).toBe(false);
  // ohne Kennung oder mit erfundener Kennung ändert sich nichts
  await expect(als(db, a2, () => db.query(`select verbrauch_zuruecknehmen($1)`, [firmaA]))).resolves.toBeDefined();
  await als(db, a2, () => db.query(`select verbrauch_zuruecknehmen(gen_random_uuid())`));
  expect(await stand(a2)).toBe(2);
  // die Kennung einer anderen Person gilt nicht
  await als(db, a1, () => db.query(`select verbrauch_zuruecknehmen($1)`, [zwei.buchung]));
  expect(await stand(a2)).toBe(2);
  // die eigene Kennung gilt genau einmal
  await als(db, a2, () => db.query(`select verbrauch_zuruecknehmen($1)`, [zwei.buchung]));
  await als(db, a2, () => db.query(`select verbrauch_zuruecknehmen($1)`, [zwei.buchung]));
  expect(await stand(a2)).toBe(1);
  await db.query(`delete from verbrauch; delete from buchungen`);
});

test('niemand liest oder schreibt die Buchungen direkt', async () => {
  await buchen(a2, firmaA);
  await expect(als(db, a2, () => db.query(`select * from buchungen`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`delete from buchungen`))).rejects.toThrow();
  await db.query(`delete from verbrauch; delete from buchungen`);
});

test('ein Entwurf entsteht nur aus einer eigenen, unverbrauchten Buchung; eine eingelöste Buchung lässt sich nicht zurücknehmen', async () => {
  await expect(als(db, a2, () => db.query(
    `insert into entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen) values ($1, $2, 'T', 'Fachlich', $3, '[]')`, [a2, firmaA, VARIANTEN]))).rejects.toThrow();
  const b = await buchen(a2, firmaA);
  await expect(als(db, a1, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', $2::jsonb, '[]'::jsonb, null)`, [b.buchung, VARIANTEN]))).rejects.toThrow();
  const id = (await als(db, a2, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', $2::jsonb, '[]'::jsonb, null) as id`, [b.buchung, VARIANTEN]))).rows[0].id;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  await expect(als(db, a2, () => db.query(`select entwurf_speichern($1, 'T2', 'Fachlich', $2::jsonb, '[]'::jsonb, null)`, [b.buchung, VARIANTEN]))).rejects.toThrow();
  await als(db, a2, () => db.query(`select verbrauch_zuruecknehmen($1)`, [b.buchung]));
  expect(await stand(a2)).toBe(1);
  const e = await als(db, a2, () => db.query(`select user_id, firma_id from entwuerfe where id = $1`, [id]));
  expect(e.rows).toEqual([{ user_id: a2, firma_id: firmaA }]);
});

test('der Zähler der Überarbeitungen ist nicht von aussen schreibbar und endet bei fünf', async () => {
  const id = (await als(db, a2, () => db.query(`select id from entwuerfe limit 1`))).rows[0].id;
  await expect(als(db, a2, () => db.query(`update entwuerfe set ueberarbeitungen = -100 where id = $1`, [id]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`update entwuerfe set firma_id = gen_random_uuid() where id = $1`, [id]))).rejects.toThrow();
  const ergebnisse: boolean[] = [];
  for (let i = 0; i < 7; i++) ergebnisse.push((await als(db, a2, () => db.query(`select ueberarbeitung_zaehlen($1) as ok`, [id]))).rows[0].ok);
  expect(ergebnisse).toEqual([true, true, true, true, true, false, false]);
  expect((await als(db, a1, () => db.query(`select ueberarbeitung_zaehlen($1) as ok`, [id]))).rows[0].ok).toBe(false);
  // den Text darf die Person weiterhin ändern
  const r = await als(db, a2, () => db.query(`update entwuerfe set varianten = $2::jsonb where id = $1`, [id, VARIANTEN]));
  expect(r.rowCount).toBe(1);
});

test('Themen lassen sich nur für die laufende Woche speichern', async () => {
  await expect(als(db, a2, () => db.query(`select themen_speichern('IT', (current_date + 14), '', '[{"titel":"erfunden"}]'::jsonb, false, 'x', 'schloss-des-servers-0123456789')`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select themen_speichern('IT', '2020-01-06', '', '[{"titel":"erfunden"}]'::jsonb, false, 'x', 'schloss-des-servers-0123456789')`))).rejects.toThrow();
  await als(db, a2, () => db.query(`select themen_speichern('IT', date_trunc('week', (now() at time zone 'Europe/Zurich'))::date, '', '[{"titel":"x"}]'::jsonb, false, 'x', 'schloss-des-servers-0123456789')`));
});

test('ein Mitglied kann die Firma verlassen und danach eine eigene anlegen; der letzte Verwalter bleibt', async () => {
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'c1@c.example', 'mitglied')`, [firmaA]));
  await als(db, c1, () => db.query(`select einladung_einloesen()`));
  await expect(als(db, c1, () => db.query(`select firma_anlegen('Firma C')`))).rejects.toThrow();
  await als(db, c1, () => db.query(`select firma_verlassen()`));
  expect((await als(db, c1, () => db.query(`select firma_anlegen('Firma C') as id`))).rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
  await expect(als(db, a1, () => db.query(`select firma_verlassen()`))).rejects.toThrow();
});

test('eine Einladung gilt nur für eine bestätigte E-Mail-Adresse', async () => {
  const d1 = (await db.query(`insert into auth.users (email, email_confirmed_at) values ('d1@d.example', null) returning id`)).rows[0].id;
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'd1@d.example', 'verwalter')`, [firmaA]));
  expect((await als(db, d1, () => db.query(`select einladung_einloesen() as f`))).rows[0].f).toBeNull();
  expect((await db.query(`select 1 from mitglieder where user_id = $1`, [d1])).rowCount).toBe(0);
});
