import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, b1: string, firmaA: string, firmaB: string, entwurfA1: string;

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  firmaB = (await als(db, b1, () => db.query(`select firma_anlegen('Firma B') as id`))).rows[0].id;
  await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'A2@a.example', 'mitglied')`, [firmaA]));
  await als(db, a2, () => db.query(`select einladung_einloesen()`));
  entwurfA1 = (await db.query(
    `insert into entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen) values ($1, $2, 'T', 'Fachlich', '[]', '[]') returning id`, [a1, firmaA])).rows[0].id;
});
afterAll(async () => { await db?.end(); });

test('firma_anlegen macht die Person zum Verwalter und legt ein leeres Profil an', async () => {
  const m = await als(db, a1, () => db.query(`select rolle from mitglieder where user_id = $1`, [a1]));
  expect(m.rows).toEqual([{ rolle: 'verwalter' }]);
  const p = await als(db, a1, () => db.query(`select was, wen, tabu from firmenprofile where firma_id = $1`, [firmaA]));
  expect(p.rows).toEqual([{ was: '', wen: '', tabu: '' }]);
});

test('eine eingelöste Einladung macht die Person zum Mitglied, auch bei anderer Grossschreibung der Adresse', async () => {
  const m = await als(db, a2, () => db.query(`select firma_id, rolle from mitglieder where user_id = $1`, [a2]));
  expect(m.rows).toEqual([{ firma_id: firmaA, rolle: 'mitglied' }]);
});

test('wer schon zu einer Firma gehört, kann keine zweite anlegen', async () => {
  await expect(als(db, a1, () => db.query(`select firma_anlegen('Zweite')`))).rejects.toThrow();
});

test('Mitglied liest keine Entwürfe eines Kollegen', async () => {
  const r = await als(db, a2, () => db.query(`select id from entwuerfe`));
  expect(r.rowCount).toBe(0);
});

test('Mitglied ändert keinen Entwurf eines Kollegen', async () => {
  const r = await als(db, a2, () => db.query(`update entwuerfe set varianten = '["gekapert"]' where id = $1`, [entwurfA1]));
  expect(r.rowCount).toBe(0);
});

test('niemand legt einen Entwurf im Namen eines anderen oder in einer fremden Firma an', async () => {
  await expect(als(db, a2, () => db.query(
    `insert into entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen) values ($1, $2, 'x', 'Fachlich', '[]', '[]')`, [a1, firmaA]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(
    `insert into entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen) values ($1, $2, 'x', 'Fachlich', '[]', '[]')`, [a2, firmaB]))).rejects.toThrow();
});

test('fremde Firma liest weder Firmenprofil noch Mitglieder noch Firma', async () => {
  for (const sql of [`select * from firmenprofile where firma_id = $1`, `select * from mitglieder where firma_id = $1`, `select * from firmen where id = $1`]) {
    const r = await als(db, b1, () => db.query(sql, [firmaA]));
    expect(r.rowCount, sql).toBe(0);
  }
});

test('Mitglied ändert das Firmenprofil nicht, Verwalter schon', async () => {
  const m = await als(db, a2, () => db.query(`update firmenprofile set was = 'gekapert' where firma_id = $1`, [firmaA]));
  expect(m.rowCount).toBe(0);
  const v = await als(db, a1, () => db.query(`update firmenprofile set was = 'IT' where firma_id = $1`, [firmaA]));
  expect(v.rowCount).toBe(1);
});

test('Mitglied legt keine Einladung an und macht sich nicht selbst zum Verwalter', async () => {
  await expect(als(db, a2, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'x@x.example', 'mitglied')`, [firmaA]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`update mitglieder set rolle = 'verwalter' where user_id = $1`, [a2]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`insert into mitglieder (firma_id, user_id, rolle) values ($1, $2, 'verwalter')`, [firmaB, a2]))).rejects.toThrow();
});

test('Verwalter liest die Stilvorlage eines Mitglieds nicht', async () => {
  await als(db, a2, () => db.query(`insert into personen (user_id, stil) values ($1, 'geheim') on conflict (user_id) do update set stil = excluded.stil`, [a2]));
  const r = await als(db, a1, () => db.query(`select * from personen where user_id = $1`, [a2]));
  expect(r.rowCount).toBe(0);
});

test('Mitglieder lesen die Themen ihrer Firma, schreiben sie aber nicht direkt', async () => {
  await db.query(`insert into themen (firma_id, branche, woche, themen, ohne_suche) values ($1, 'IT', '2026-12-14', '[]', false)`, [firmaA]);
  const r = await als(db, a2, () => db.query(`select branche from themen`));
  expect(r.rowCount).toBe(1);
  expect((await als(db, b1, () => db.query(`select branche from themen`))).rowCount).toBe(0);
  await expect(als(db, a2, () => db.query(`insert into themen (branche, woche, themen, ohne_suche) values ('X', '2026-12-14', '[]', false)`))).rejects.toThrow();
});

test('ohne Anmeldung ist nichts lesbar', async () => {
  await db.query('begin');
  await db.query('set local role anon');
  await expect(db.query('select * from firmen')).rejects.toThrow();
  await db.query('rollback');
});

test('Einstellungen der Firma: Mitglieder lesen, nur Verwalter ändern, fremde Firma sieht nichts', async () => {
  const leer = await als(db, a2, () => db.query(`select einstellungen from firmenprofile where firma_id = $1`, [firmaA]));
  expect(leer.rows).toEqual([{ einstellungen: {} }]);
  const mitglied = await als(db, a2, () => db.query(`update firmenprofile set einstellungen = '{"signatur":"gekapert"}' where firma_id = $1`, [firmaA]));
  expect(mitglied.rowCount).toBe(0);
  const chef = await als(db, a1, () => db.query(`update firmenprofile set einstellungen = '{"signatur":"Mehr auf flexunite.ch"}' where firma_id = $1`, [firmaA]));
  expect(chef.rowCount).toBe(1);
  const fremd = await als(db, b1, () => db.query(`select einstellungen from firmenprofile where firma_id = $1`, [firmaA]));
  expect(fremd.rowCount).toBe(0);
  const fremdSchreibt = await als(db, b1, () => db.query(`update firmenprofile set einstellungen = '{}' where firma_id = $1`, [firmaA]));
  expect(fremdSchreibt.rowCount).toBe(0);
});

test('Einstellungen müssen ein Objekt sein und dürfen nicht riesig werden', async () => {
  await expect(als(db, a1, () => db.query(`update firmenprofile set einstellungen = '[1,2]' where firma_id = $1`, [firmaA]))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`update firmenprofile set einstellungen = jsonb_build_object('x', repeat('a', 30000)) where firma_id = $1`, [firmaA]))).rejects.toThrow();
});

test('Entwürfe: eigener Entwurf lässt sich planen, als gepostet markieren und mit Ergebnis versehen, fremder nicht', async () => {
  const ok = await als(db, a1, () => db.query(
    `update entwuerfe set geplant = '2026-12-22', gepostet = true, ergebnis = '{"variante":0,"reaktionen":4,"kommentare":2,"aufrufe":90}' where id = $1`, [entwurfA1]));
  expect(ok.rowCount).toBe(1);
  const fremd = await als(db, a2, () => db.query(`update entwuerfe set gepostet = true where id = $1`, [entwurfA1]));
  expect(fremd.rowCount).toBe(0);
});

test('Entwürfe: Serie, Angebot, Herkunft und Zähler sind nicht direkt änderbar', async () => {
  for (const sql of [`update entwuerfe set serie = '{"name":"x","nr":9}' where id = $1`, `update entwuerfe set angebot = 'x' where id = $1`,
    `update entwuerfe set aus_notiz = true where id = $1`, `update entwuerfe set ueberarbeitungen = 0 where id = $1`]) {
    await expect(als(db, a1, () => db.query(sql, [entwurfA1])), sql).rejects.toThrow();
  }
  await expect(als(db, a1, () => db.query(`update entwuerfe set ergebnis = '[1]' where id = $1`, [entwurfA1]))).rejects.toThrow();
});

test('entwurf_speichern legt Serie, Angebot und Herkunft aus den Zusatzangaben ab', async () => {
  const b = (await als(db, a1, () => db.query(`select * from verbrauch_buchen($1)`, [firmaA]))).rows[0];
  const id = (await als(db, a1, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', '[]'::jsonb, '[]'::jsonb, null, $2::jsonb) as id`,
    [b.buchung, JSON.stringify({ serie: { name: 'Tech-Tipp', nr: 3 }, angebot: 'Checkliste', aus_notiz: true })]))).rows[0].id;
  const r = await als(db, a1, () => db.query(`select serie, angebot, aus_notiz, gepostet from entwuerfe where id = $1`, [id]));
  expect(r.rows[0]).toEqual({ serie: { name: 'Tech-Tipp', nr: 3 }, angebot: 'Checkliste', aus_notiz: true, gepostet: false });
});
