// Kosten der KI, Kostenrahmen der Firma und die Behebungen K2, K3 und K6. Sicht einer Person mit eigenem Zugang.
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Client } from 'pg';
import { als, frischeDatenbank, neuerNutzer, weitereVerbindung } from './datenbank';

let db: Client;
let a1: string, a2: string, a3: string, b1: string, firmaA: string, firmaB: string;

const WOCHE = `date_trunc('week', (now() at time zone 'Europe/Zurich'))::date`;
const SCHLOSS = 'schloss-des-servers-fuer-firma-a-0123456789';
const VARIANTEN = JSON.stringify([{ titel: 'A', text: 'a', bildzeile: 'A' }, { titel: 'B', text: 'b', bildzeile: 'B' }, { titel: 'C', text: 'c', bildzeile: 'C' }]);
const kosten = (wer: string, firma: string, usd: number, eingabe = 1000, ausgabe = 500, suchen = 0) =>
  als(db, wer, () => db.query(`select kosten_buchen($1, $2, $3, $4, $5)`, [firma, eingabe, ausgabe, suchen, usd]));
const budget = (wer: string, firma: string) => als(db, wer, () => db.query(`select erreicht, budget_usd::float as budget from budget_pruefen($1)`, [firma])).then((r) => r.rows[0]);
const themen = (wer: string, titel: string, schloss: string | null) =>
  als(db, wer, () => db.query(`select themen_speichern('IT', ${WOCHE}, '', $1::jsonb, false, 'sig', $2)`, [JSON.stringify([{ titel }]), schloss]));
const themenTitel = async () => (await db.query(`select themen->0->>'titel' as t from themen where firma_id = $1 and branche = 'IT'`, [firmaA])).rows[0]?.t;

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
  firmaB = (await als(db, b1, () => db.query(`select firma_anlegen('Firma B') as id`))).rows[0].id;
  for (const [mail, wer] of [['a2@a.example', a2], ['a3@a.example', a3]] as const) {
    await als(db, a1, () => db.query(`insert into einladungen (firma_id, email, rolle) values ($1, $2, 'mitglied')`, [firmaA, mail]));
    await als(db, wer, () => db.query(`select einladung_einloesen()`));
  }
});
afterAll(async () => { await db?.end(); });

test('Kostenrahmen: ohne Einstellung 50 USD und 40 Hilfsaufrufe; setzen nur Verwalter, nur in den erlaubten Bereichen', async () => {
  expect(await als(db, a1, () => db.query(`select kosten_usd::float, budget_usd::float, hilfen_pro_tag from firma_kosten()`)).then((r) => r.rows[0]))
    .toEqual({ kosten_usd: 0, budget_usd: 50, hilfen_pro_tag: 40 });
  await expect(als(db, a2, () => db.query(`select kostenrahmen_setzen(500, 100)`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select * from firma_kosten()`))).rejects.toThrow();
  for (const [b, h] of [[0.5, 40], [100001, 40], [50, 0], [50, 1001], [null, 40], [50, null], [-5, 40]]) {
    await expect(als(db, a1, () => db.query(`select kostenrahmen_setzen($1, $2)`, [b, h]))).rejects.toThrow();
  }
  await als(db, a1, () => db.query(`select kostenrahmen_setzen(20, 3)`));
  expect(await als(db, a1, () => db.query(`select budget_usd::float, hilfen_pro_tag from firma_kosten()`)).then((r) => r.rows[0])).toEqual({ budget_usd: 20, hilfen_pro_tag: 3 });
  // Die andere Firma behält ihren Rahmen
  expect(await als(db, b1, () => db.query(`select budget_usd::float from firma_kosten()`)).then((r) => r.rows[0].budget_usd)).toBe(50);
  await expect(als(db, a1, () => db.query(`update firmenschluessel set budget_usd = 100000`))).rejects.toThrow();
});

test('Tageslimit der Hilfsaufrufe kommt aus dem Kostenrahmen, mein_stand zeigt Hilfsaufrufe heute', async () => {
  const hilfe = () => als(db, a3, () => db.query(`select * from hilfe_buchen($1)`, [firmaA])).then((r) => r.rows[0]);
  expect(await hilfe()).toEqual({ erlaubt: true, limit_pro_tag: 3 });
  await hilfe(); await hilfe();
  expect(await hilfe()).toEqual({ erlaubt: false, limit_pro_tag: 3 });
  const s = await als(db, a3, () => db.query(`select hilfen_heute, hilfen_pro_tag from mein_stand()`));
  expect(s.rows[0]).toEqual({ hilfen_heute: 3, hilfen_pro_tag: 3 });
});

test('Kosten buchen: nur für die eigene Firma, nie negativ, nicht unplausibel hoch, Tabelle nicht direkt erreichbar', async () => {
  await kosten(a2, firmaA, 1.25, 50_000, 10_000, 2);
  await kosten(a2, firmaA, 0.75);
  await kosten(a3, firmaA, 3);
  await expect(kosten(b1, firmaA, 1)).rejects.toThrow();
  await expect(kosten(a2, firmaB, 1)).rejects.toThrow();
  await expect(kosten(a2, firmaA, -5)).rejects.toThrow();
  await expect(kosten(a2, firmaA, 1, -1)).rejects.toThrow();
  await expect(kosten(a2, firmaA, 1, 1, -1)).rejects.toThrow();
  await expect(kosten(a2, firmaA, 1, 1, 1, -1)).rejects.toThrow();
  await expect(kosten(a2, firmaA, 5000)).rejects.toThrow();
  await expect(kosten(a2, firmaA, 1, 50_000_000)).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select * from kosten`))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`update kosten set usd = 0`))).rejects.toThrow();
  await expect(als(db, a1, () => db.query(`delete from kosten`))).rejects.toThrow();
  const r = await db.query(`select user_id, usd::float, eingabe::int, ausgabe::int, suchen, aufrufe from kosten where user_id = $1`, [a2]);
  expect(r.rows).toEqual([{ user_id: a2, usd: 2, eingabe: 51_000, ausgabe: 10_500, suchen: 2, aufrufe: 2 }]);
});

test('Budget gilt für die ganze Firma: erreicht, sobald alle zusammen es ausgeschöpft haben; die andere Firma nicht', async () => {
  expect(await budget(a2, firmaA)).toEqual({ erreicht: false, budget: 20 });
  await kosten(a3, firmaA, 15);
  expect(await budget(a2, firmaA)).toEqual({ erreicht: true, budget: 20 });
  expect(await budget(a1, firmaA)).toEqual({ erreicht: true, budget: 20 });
  expect(await budget(b1, firmaB)).toEqual({ erreicht: false, budget: 50 });
  await expect(budget(b1, firmaA)).rejects.toThrow();
  await als(db, a1, () => db.query(`select kostenrahmen_setzen(100, 3)`));
  expect((await budget(a2, firmaA)).erreicht).toBe(false);
});

test('Verwalter sehen die Kosten der Firma und jeder Person, Mitglieder nicht', async () => {
  expect(await als(db, a1, () => db.query(`select kosten_usd::float from firma_kosten()`)).then((r) => r.rows[0].kosten_usd)).toBe(20);
  const r = await als(db, a1, () => db.query(`select email, usd::float from mitglieder_uebersicht() order by email`));
  expect(r.rows).toEqual([{ email: 'a1@a.example', usd: 0 }, { email: 'a2@a.example', usd: 2 }, { email: 'a3@a.example', usd: 18 }]);
  await expect(als(db, a2, () => db.query(`select * from mitglieder_uebersicht()`))).rejects.toThrow();
  expect((await als(db, b1, () => db.query(`select kosten_usd::float from firma_kosten()`))).rows[0].kosten_usd).toBe(0);
});

test('K3: die Themenliste schreibt nur, wer das Schloss des Servers kennt; ohne Schloss legt der erste Aufruf es fest', async () => {
  // Firma A hat noch keinen Schlüssel mit Schloss: Der erste Aufruf legt es fest
  await themen(a2, 'vom Server', SCHLOSS);
  expect(await themenTitel()).toBe('vom Server');
  await expect(themen(a3, 'überschrieben', 'irgendein-anderes-schloss-xyz')).rejects.toThrow();
  await expect(themen(a3, 'überschrieben', null)).rejects.toThrow();
  await expect(themen(a3, 'überschrieben', 'kurz')).rejects.toThrow();
  expect(await themenTitel()).toBe('vom Server');
  await themen(a3, 'neu vom Server', SCHLOSS);
  expect(await themenTitel()).toBe('neu vom Server');
  // Hinterlegt der Verwalter den Schlüssel neu, setzt der Server das Schloss neu
  const NEU = 'neues-schloss-nach-neuem-schluessel-0123';
  await expect(als(db, a2, () => db.query(`select firmenschluessel_setzen('v1.x', 'abcd', $1)`, [NEU]))).rejects.toThrow();
  await als(db, a1, () => db.query(`select firmenschluessel_setzen('v1.x', 'abcd', $1)`, [NEU]));
  await expect(themen(a2, 'altes Schloss', SCHLOSS)).rejects.toThrow();
  await themen(a2, 'neues Schloss', NEU);
  expect(await themenTitel()).toBe('neues Schloss');
  // Ohne Schloss beim Hinterlegen bleibt das bisherige stehen
  await als(db, a1, () => db.query(`select firmenschluessel_setzen('v1.y', 'efgh')`));
  await themen(a2, 'noch gültig', NEU);
  expect(await themenTitel()).toBe('noch gültig');
});

test('K6: eine Variante wird feldweise geändert; gleichzeitige Änderungen bleiben beide erhalten; nur eigene Entwürfe', async () => {
  const id = await entwurfVon(a2);
  const zweite = await weitereVerbindung();
  try {
    // Zwei Fenster: Hook-Check und Karussell, gleichzeitig offen
    await zweite.query('begin');
    await zweite.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: a2, role: 'authenticated' })]);
    await zweite.query('set local role authenticated');
    await zweite.query(`select variante_aendern($1, 0, '{"hook":{"note":7}}'::jsonb)`, [id]);
    const parallel = als(db, a2, () => db.query(`select variante_aendern($1, 0, '{"folien":[{"titel":"F","text":"f"}]}'::jsonb) as ok`, [id]));
    await new Promise((r) => setTimeout(r, 100));
    await zweite.query('commit');
    expect((await parallel).rows[0].ok).toBe(true);
  } finally { await zweite.end(); }
  const v = (await db.query(`select varianten from entwuerfe where id = $1`, [id])).rows[0].varianten;
  expect(v[0]).toEqual({ titel: 'A', text: 'a', bildzeile: 'A', hook: { note: 7 }, folien: [{ titel: 'F', text: 'f' }] });
  expect(v[1]).toEqual({ titel: 'B', text: 'b', bildzeile: 'B' });
  // Felder entfernen und setzen in einem Schritt, wie beim Überarbeiten
  await als(db, a2, () => db.query(`select variante_aendern($1, 0, '{"text":"neu"}'::jsonb, array['hook','folien'])`, [id]));
  expect((await db.query(`select varianten->0 as v from entwuerfe where id = $1`, [id])).rows[0].v).toEqual({ titel: 'A', text: 'neu', bildzeile: 'A' });
  // Fremde Entwürfe und ungültige Varianten bleiben unberührt
  expect((await als(db, a3, () => db.query(`select variante_aendern($1, 0, '{"text":"fremd"}'::jsonb) as ok`, [id]))).rows[0].ok).toBe(false);
  expect((await als(db, b1, () => db.query(`select variante_aendern($1, 0, '{"text":"fremd"}'::jsonb) as ok`, [id]))).rows[0].ok).toBe(false);
  await expect(als(db, a2, () => db.query(`select variante_aendern($1, 3, '{"text":"x"}'::jsonb)`, [id]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select variante_aendern($1, 0, '[1]'::jsonb)`, [id]))).rejects.toThrow();
  await expect(als(db, a2, () => db.query(`select variante_aendern($1, 0, $2::jsonb)`, [id, JSON.stringify({ text: 'x'.repeat(200_000) })]))).rejects.toThrow();
  expect((await db.query(`select varianten->0->>'text' as t from entwuerfe where id = $1`, [id])).rows[0].t).toBe('neu');
});

test('K2: entfernt der Verwalter ein Mitglied, sind dessen Entwürfe dieser Firma gelöscht, die anderer bleiben', async () => {
  const weg = await entwurfVon(a3);
  const bleibt = await entwurfVon(a2);
  await als(db, a1, () => db.query(`delete from mitglieder where user_id = $1`, [a3]));
  expect((await db.query(`select id from entwuerfe where id = $1`, [weg])).rows).toEqual([]);
  expect((await db.query(`select id from entwuerfe where id = $1`, [bleibt])).rows).toHaveLength(1);
  // Ein Mitglied darf niemanden entfernen, also auch keine fremden Entwürfe löschen
  await als(db, a2, () => db.query(`delete from mitglieder where user_id = $1`, [a1]));
  expect((await db.query(`select 1 from mitglieder where user_id = $1`, [a1])).rowCount).toBe(1);
});
