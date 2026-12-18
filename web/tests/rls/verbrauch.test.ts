import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer, weitereVerbindung } from './datenbank';

let db: Client;
let a1: string, a2: string, a3: string, b1: string, firmaA: string, firmaB: string;

const buchen = (c: Client, wer: string, firma: string) =>
  als(c, wer, () => c.query(`select erlaubt, posts, limit_pro_person from verbrauch_buchen($1)`, [firma])).then((r) => r.rows[0]);

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  a3 = await neuerNutzer(db, 'a3@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  firmaB = (await als(db, b1, () => db.query(`select firma_anlegen('Firma B') as id`))).rows[0].id;
  for (const [mail, wer] of [['a2@a.example', a2], ['a3@a.example', a3]] as const) {
    await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, $2, 'mitglied')`, [firmaA, mail]));
    await als(db, wer, () => db.query(`select einladung_einloesen()`));
  }
});
afterAll(async () => { await db?.end(); });

test('ohne Einstellung gilt das Limit 30', async () => {
  const r = await als(db, a1, () => db.query(`select endung, limit_pro_person from firmenschluessel_info`));
  expect(r.rows).toEqual([{ endung: null, limit_pro_person: 30 }]);
});

test('nur Verwalter setzen Schlüssel und Limit', async () => {
  await expect(als(db, a2, () => db.query(`select firmenschluessel_setzen('v1.x.y.z', 'abcd')`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select limit_setzen(5)`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select firmenschluessel_entfernen()`))).rejects.toThrow();
  await als(db, a1, () => db.query(`select firmenschluessel_setzen('v1.x.y.z', 'abcd')`));
  await als(db, a1, () => db.query(`select limit_setzen(2)`));
  const r = await als(db, a2, () => db.query(`select endung, limit_pro_person from firmenschluessel_info`));
  expect(r.rows).toEqual([{ endung: 'abcd', limit_pro_person: 2 }]);
  await expect(als(db, a1, () => db.query(`select limit_setzen(0)`))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`select limit_setzen(1001)`))).rejects.toThrow();
});

test('niemand liest die Tabelle firmenschluessel direkt, die andere Firma sieht nichts', async () => {
  await expect(als(db, a2, () => db.query(`select * from firmenschluessel`))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`select * from firmenschluessel`))).rejects.toThrow();
  const fremd = await als(db, b1, () => db.query(`select * from firmenschluessel_info`));
  expect(fremd.rows).toEqual([{ firma_id: firmaB, endung: null, limit_pro_person: 30 }]);
  const chiffre = await als(db, b1, () => db.query(`select firmenschluessel_chiffre() as c`));
  expect(chiffre.rows[0].c).toBeNull();
  const eigene = await als(db, a2, () => db.query(`select firmenschluessel_chiffre() as c`));
  expect(eigene.rows[0].c).toBe('v1.x.y.z');
});

test('bei Limit 2 sind zwei Buchungen erlaubt, die dritte nicht, und posts bleibt 2', async () => {
  expect(await buchen(db, a2, firmaA)).toEqual({ erlaubt: true, posts: 1, limit_pro_person: 2 });
  expect(await buchen(db, a2, firmaA)).toEqual({ erlaubt: true, posts: 2, limit_pro_person: 2 });
  expect(await buchen(db, a2, firmaA)).toEqual({ erlaubt: false, posts: 2, limit_pro_person: 2 });
});

test('buchen geht nur für die eigene Firma', async () => {
  await expect(buchen(db, a2, firmaB)).rejects.toThrow();
});

test('zurücknehmen mit der Kennung der Buchung senkt den Zähler um eins', async () => {
  await db.query(`update verbrauch set posts = 1 where user_id = $1`, [a2]);
  const b = (await als(db, a2, () => db.query(`select buchung from verbrauch_buchen($1)`, [firmaA]))).rows[0].buchung;
  await als(db, a2, () => db.query(`select verbrauch_zuruecknehmen($1)`, [b]));
  expect(await buchen(db, a2, firmaA)).toEqual({ erlaubt: true, posts: 2, limit_pro_person: 2 });
});

test('zehn gleichzeitige Buchungen bei Limit 3 ergeben genau drei erlaubte', async () => {
  await als(db, a1, () => db.query(`select limit_setzen(3)`));
  const verbindungen = await Promise.all(Array.from({ length: 10 }, () => weitereVerbindung()));
  try {
    const ergebnisse = await Promise.all(verbindungen.map((c) => buchen(c, a3, firmaA)));
    expect(ergebnisse.filter((e) => e.erlaubt)).toHaveLength(3);
    const stand = await als(db, a3, () => db.query(`select posts from verbrauch where user_id = $1`, [a3]));
    expect(stand.rows).toEqual([{ posts: 3 }]);
  } finally {
    await Promise.all(verbindungen.map((c) => c.end()));
  }
});

test('ein neuer Monat beginnt bei null', async () => {
  await db.query(`update verbrauch set monat = (monat - interval '1 month')::date where user_id = $1`, [a3]);
  expect(await buchen(db, a3, firmaA)).toEqual({ erlaubt: true, posts: 1, limit_pro_person: 3 });
});

test('niemand schreibt verbrauch direkt', async () => {
  await expect(als(db, a2, () => db.query(`update verbrauch set posts = 0 where user_id = $1`, [a2]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`insert into verbrauch (user_id, firma_id, monat, posts) values ($1, $2, '2020-01-01', 0)`, [a2, firmaA]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`delete from verbrauch where user_id = $1`, [a2]))).rejects.toThrow();
});

test('Mitglied sieht nur den eigenen Verbrauch, Verwalter den der Firma, fremde Verwalter nichts', async () => {
  const eigen = await als(db, a2, () => db.query(`select user_id from verbrauch`));
  expect(new Set(eigen.rows.map((z) => z.user_id))).toEqual(new Set([a2]));
  const firma = await als(db, a1, () => db.query(`select user_id from verbrauch`));
  expect(firma.rows.map((z) => z.user_id)).toContain(a2);
  const fremd = await als(db, b1, () => db.query(`select user_id from verbrauch where firma_id = $1`, [firmaA]));
  expect(fremd.rows).toEqual([]);
});

test('die Übersicht mit Adressen sehen nur Verwalter, und nur für die eigene Firma', async () => {
  await expect(als(db, a2, () => db.query(`select * from mitglieder_uebersicht()`))).rejects.toThrow();
  const r = await als(db, a1, () => db.query(`select email, rolle, posts from mitglieder_uebersicht() order by email`));
  expect(r.rows).toEqual([
    { email: 'a1@a.example', rolle: 'verwalter', posts: 0 },
    { email: 'a2@a.example', rolle: 'mitglied', posts: 2 },
    { email: 'a3@a.example', rolle: 'mitglied', posts: 1 },
  ]);
  const b = await als(db, b1, () => db.query(`select email from mitglieder_uebersicht()`));
  expect(b.rows).toEqual([{ email: 'b1@b.example' }]);
});

test('Themen gehören zur Firma: speichern nur über die Funktion, die andere Firma sieht sie nicht', async () => {
  const woche = `date_trunc('week', (now() at time zone 'Europe/Zurich'))::date`;
  await expect(als(db, a2, () => db.query(`insert into themen (firma_id, branche, woche, themen) values ($1, 'IT', ${woche}, '[]')`, [firmaA]))).rejects.toThrow();
  await als(db, a2, () => db.query(`select themen_speichern('IT', ${woche}, '', '[{"titel":"x"}]'::jsonb, false, 's', 'schloss-des-servers-0123456789')`));
  const eigene = await als(db, a1, () => db.query(`select themen from themen where branche = 'IT'`));
  expect(eigene.rows).toEqual([{ themen: [{ titel: 'x' }] }]);
  const fremd = await als(db, b1, () => db.query(`select * from themen`));
  expect(fremd.rows).toEqual([]);
});

test('mein_stand nennt eigene Posts im laufenden Monat, Limit, Endung des Schlüssels und Hilfsaufrufe heute', async () => {
  const r = await als(db, a2, () => db.query(`select * from mein_stand()`));
  expect(r.rows).toEqual([{ posts: 2, limit_pro_person: 3, endung: 'abcd', hilfen_heute: 0, hilfen_pro_tag: 40 }]);
  const b = await als(db, b1, () => db.query(`select * from mein_stand()`));
  expect(b.rows).toEqual([{ posts: 0, limit_pro_person: 30, endung: null, hilfen_heute: 0, hilfen_pro_tag: 40 }]);
});
