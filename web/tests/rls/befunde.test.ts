// Regeln, die nach der unabhängigen Prüfung vom 18.12.2026 dazukamen. Sicht einer Person mit eigenem Zugang.
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer } from './datenbank';

let db: Client;
let a1: string, a2: string, a3: string, b1: string, firmaA: string;

const WOCHE = `date_trunc('week', (now() at time zone 'Europe/Zurich'))::date`;
const VARIANTEN = JSON.stringify([{ titel: 'A', text: 'a', bildzeile: '' }, { titel: 'B', text: 'b', bildzeile: '' }, { titel: 'C', text: 'c', bildzeile: '' }]);
const hilfe = (wer: string, firma: string) => als(db, wer, () => db.query(`select * from hilfe_buchen($1)`, [firma])).then((r) => r.rows[0]);

async function entwurfVon(wer: string): Promise<string> {
  const b = (await als(db, wer, () => db.query(`select * from verbrauch_buchen($1)`, [firmaA]))).rows[0];
  return (await als(db, wer, () => db.query(`select entwurf_speichern($1, 'T', 'Fachlich', $2::jsonb, '[]'::jsonb, null) as id`, [b.buchung, VARIANTEN]))).rows[0].id;
}

beforeAll(async () => {
  db = await frischeDatenbank();
  a1 = await neuerNutzer(db, 'a1@a.example');
  a2 = await neuerNutzer(db, 'a2@a.example');
  a3 = await neuerNutzer(db, 'a3@a.example');
  b1 = await neuerNutzer(db, 'b1@b.example');
  firmaA = (await als(db, a1, () => db.query(`select firma_anlegen('Firma A') as id`))).rows[0].id;
  await als(db, b1, () => db.query(`select firma_anlegen('Firma B')`));
  for (const [mail, wer] of [['a2@a.example', a2], ['a3@a.example', a3]] as const) {
    await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, $2, 'mitglied')`, [firmaA, mail]));
    await als(db, wer, () => db.query(`select einladung_einloesen()`));
  }
});
afterAll(async () => { await db?.end(); });

test('Hilfsaufrufe: höchstens 40 pro Person und Tag, nur für die eigene Firma, Zähler nicht direkt schreibbar', async () => {
  const erste = await hilfe(a2, firmaA);
  expect(erste).toEqual({ erlaubt: true, limit_pro_tag: 40 });
  for (let i = 1; i < 40; i++) await hilfe(a2, firmaA);
  expect(await hilfe(a2, firmaA)).toEqual({ erlaubt: false, limit_pro_tag: 40 });
  // Die Kollegin hat ihr eigenes Kontingent
  expect((await hilfe(a3, firmaA)).erlaubt).toBe(true);
  await expect(hilfe(b1, firmaA)).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`delete from hilfsaufrufe`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`update hilfsaufrufe set anzahl = 0`))).rejects.toThrow();
});

test('Themen werden je Suchgebiet gespeichert, mit Unterschrift, und eine neue Liste ersetzt die alte', async () => {
  await als(db, a2, () => db.query(`select themen_speichern('IT', ${WOCHE}, '', '[{"titel":"alle"}]'::jsonb, false, 'sig1', 'schloss-des-servers-0123456789')`));
  await als(db, a2, () => db.query(`select themen_speichern('IT', ${WOCHE}, 'Cloud', '[{"titel":"cloud"}]'::jsonb, false, 'sig2', 'schloss-des-servers-0123456789')`));
  await als(db, a2, () => db.query(`select themen_speichern('IT', ${WOCHE}, '', '[{"titel":"neu"}]'::jsonb, false, 'sig3', 'schloss-des-servers-0123456789')`));
  const r = await als(db, a1, () => db.query(`select fokus, themen, signatur from themen where branche = 'IT' order by fokus`));
  expect(r.rows).toEqual([{ fokus: '', themen: [{ titel: 'neu' }], signatur: 'sig3' }, { fokus: 'Cloud', themen: [{ titel: 'cloud' }], signatur: 'sig2' }]);
});

test('Varianten eines eigenen Entwurfs lassen sich direkt ändern, aber nicht beliebig gross', async () => {
  const id = await entwurfVon(a2);
  const gross = JSON.stringify([{ titel: 'A', text: 'x'.repeat(200_000), bildzeile: '' }]);
  await expect(als(db, a2, () => db.query(`update entwuerfe set varianten = $2::jsonb where id = $1`, [id, gross]))).rejects.toThrow();
  const r = await als(db, a2, () => db.query(`update entwuerfe set varianten = $2::jsonb where id = $1`, [id, VARIANTEN]));
  expect(r.rowCount).toBe(1);
});

test('eine gezählte Überarbeitung gibt nur der Server zurück, nur beim eigenen Entwurf und nicht unter null', async () => {
  const SCHLOSS = 'schloss-des-servers-0123456789';
  // Das Schloss der Firma ist gesetzt (der Server setzt es mit dem Schlüssel oder der ersten Themenliste)
  await als(db, a2, () => db.query(`select themen_speichern('IT', ${WOCHE}, '', '[{"titel":"neu"}]'::jsonb, false, 'sig3', $1)`, [SCHLOSS]));
  const id = await entwurfVon(a2);
  await als(db, a2, () => db.query(`select ueberarbeitung_zaehlen($1)`, [id]));
  const zaehler = async () => (await als(db, a2, () => db.query(`select ueberarbeitungen from entwuerfe where id = $1`, [id]))).rows[0].ueberarbeitungen;
  // Befund 4 der vierten Prüfung: ohne den Nachweis des Servers lässt sich nichts zurücknehmen
  await expect(als(db, a2, () => db.query(`select ueberarbeitung_zuruecknehmen($1, null)`, [id]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select ueberarbeitung_zuruecknehmen($1, 'falsches-schloss-0123456789')`, [id]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select ueberarbeitung_zuruecknehmen($1)`, [id]))).rejects.toThrow();
  expect(await zaehler()).toBe(1);
  await als(db, a1, () => db.query(`select ueberarbeitung_zuruecknehmen($1, $2)`, [id, SCHLOSS]));
  expect(await zaehler()).toBe(1);
  await als(db, a2, () => db.query(`select ueberarbeitung_zuruecknehmen($1, $2)`, [id, SCHLOSS]));
  await als(db, a2, () => db.query(`select ueberarbeitung_zuruecknehmen($1, $2)`, [id, SCHLOSS]));
  expect(await zaehler()).toBe(0);
});

test('wer aus der Firma entfernt wird, liest die eigenen Entwürfe aus dieser Firma nicht mehr', async () => {
  await entwurfVon(a3);
  expect((await als(db, a3, () => db.query(`select id from entwuerfe`))).rows).toHaveLength(1);
  await als(db, a1, () => db.query(`delete from mitglieder where user_id = $1`, [a3]));
  expect((await als(db, a3, () => db.query(`select id from entwuerfe`))).rows).toEqual([]);
});

test('neue Konten nur mit offener Einladung oder freigegebener Domain, auch an der App vorbei', async () => {
  // Läuft so, wie Supabase den Hook aufruft: als supabase_auth_admin
  await db.query('set role supabase_auth_admin');
  try {
    const pruefe = async (email: string) => (await db.query(`select public.registrierung_pruefen($1::jsonb) as a`, [JSON.stringify({ user: { email }, metadata: {} })])).rows[0].a;
    expect(await pruefe('fremd@irgendwo.example')).toMatchObject({ error: { http_code: 403 } });
    await db.query('reset role');
    await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, 'Neu@A.example', 'mitglied')`, [firmaA]));
    await db.query(`insert into registrierung_domains (domain) values ('flexunite.ch')`);
    await db.query('set role supabase_auth_admin');
    expect(await pruefe('neu@a.example')).toEqual({});
    expect(await pruefe('jemand@flexunite.ch')).toEqual({});
    expect(await pruefe('jemand@nichtflexunite.ch')).toMatchObject({ error: { http_code: 403 } });
  } finally { await db.query('reset role'); }
  await expect(als(db, a2, () => db.query(`select public.registrierung_pruefen('{}'::jsonb)`))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`insert into registrierung_domains (domain) values ('boese.example')`))).rejects.toThrow();
});
