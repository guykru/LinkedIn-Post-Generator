import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { oeffneAktualisierung } from '../aktualisierung.js';

const A = 'a'.repeat(40), B = 'b'.repeat(40), C = 'c'.repeat(40);
const commit = (sha, titel) => ({ sha, commit: { message: titel + '\n\nEinzelheiten', committer: { date: '2026-12-18T10:00:00Z' } } });
const github = (liste) => { const f = async () => { f.aufrufe++; return { ok: true, json: async () => liste }; }; f.aufrufe = 0; return f; };
const da = (p) => access(p).then(() => true, () => false);

async function mitOrdner(fn) {
  const d = await mkdtemp(join(tmpdir(), 'lpg-'));
  try { await fn(d, (s) => writeFile(join(d, 'stand.json'), '\ufeff' + JSON.stringify(s))); } finally { await rm(d, { recursive: true }); }
}

test('zeigt laufende und neueste Version und was dazwischen neu ist', () => mitOrdner(async (ordner, stand) => {
  await stand({ version: A, laeuft: false, ok: true, meldung: 'Schon aktuell.', zeit: '2026-12-18T11:00:00Z' });
  const s = await (await oeffneAktualisierung({ ordner, fetch: github([commit(C, 'Drei'), commit(B, 'Zwei'), commit(A, 'Eins')]) })).status();
  assert.deepEqual(s.laufend, { version: 'aaaaaaa', titel: 'Eins', datum: '2026-12-18T10:00:00Z' });
  assert.equal(s.neueste.version, 'ccccccc');
  assert.deepEqual(s.neuerungen, ['Drei', 'Zwei']);
  assert.equal(s.eingerichtet, true);
  assert.equal(s.letzter.meldung, 'Schon aktuell.');
}));

test('gleicher Stand heisst nichts Neues', () => mitOrdner(async (ordner, stand) => {
  await stand({ version: A, laeuft: false, ok: true, meldung: '', zeit: '' });
  const s = await (await oeffneAktualisierung({ ordner, fetch: github([commit(A, 'Eins')]) })).status();
  assert.deepEqual(s.neuerungen, []);
}));

test('ohne GitHub bleibt die laufende Version sichtbar', () => mitOrdner(async (ordner, stand) => {
  await stand({ version: A, laeuft: false, ok: true, meldung: '', zeit: '' });
  for (const fetch of [async () => { throw new Error('offline'); }, async () => ({ ok: false, status: 403 })]) {
    const s = await (await oeffneAktualisierung({ ordner, fetch })).status();
    assert.equal(s.laufend.version, 'aaaaaaa');
    assert.equal(s.neueste, null);
    assert.equal(s.neuerungen, null);
  }
}));

test('GitHub wird höchstens einmal je Minute gefragt', () => mitOrdner(async (ordner) => {
  const fetch = github([commit(A, 'Eins')]);
  let zeit = 1_000_000;
  const a = await oeffneAktualisierung({ ordner, fetch, jetzt: () => zeit });
  await a.status(); await a.status();
  assert.equal(fetch.aufrufe, 1);
  zeit += 61_000;
  await a.status();
  assert.equal(fetch.aufrufe, 2);
}));

test('ohne Stand vom Rechner ist die Aktualisierung nicht eingerichtet', () => mitOrdner(async (ordner) => {
  const s = await (await oeffneAktualisierung({ ordner, fetch: github([commit(A, 'Eins')]) })).status();
  assert.equal(s.eingerichtet, false);
  assert.equal(s.laufend, null);
}));

test('ein hängen gebliebener Lauf gilt nach 15 Minuten als beendet', () => mitOrdner(async (ordner, stand) => {
  await stand({ version: A, laeuft: true, ok: true, meldung: '', zeit: '2026-12-18T11:00:00Z' });
  const bei = async (t) => (await (await oeffneAktualisierung({ ordner, fetch: github([]), jetzt: () => Date.parse(t) })).status()).laeuft;
  assert.equal(await bei('2026-12-18T11:05:00Z'), true);
  assert.equal(await bei('2026-12-18T11:16:00Z'), false);
}));

test('nur der Rechner selbst kann ein Update auslösen', () => mitOrdner(async (ordner, stand) => {
  await stand({ version: A, laeuft: false, ok: true, meldung: '', zeit: '' });
  const s = createApp({ aktualisierung: await oeffneAktualisierung({ ordner, fetch: github([commit(A, 'Eins')]) }), log() {} });
  const basis = [];
  for (const srv of [s.oeffentlich, s.verwaltung]) { await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); basis.push('http://127.0.0.1:' + srv.address().port + '/api/aktualisierung'); }
  const [netz, lokal] = basis;
  const post = (u, origin = new URL(u).origin) => fetch(u, { method: 'POST', headers: { origin } });
  try {
    assert.equal((await (await fetch(netz)).json()).aenderbar, false);
    assert.equal((await post(netz)).status, 403);
    assert.equal((await post(lokal, 'http://boese.example')).status, 403);
    assert.equal(await da(join(ordner, 'anfrage')), false);
    const antwort = await (await post(lokal)).json();
    assert.equal(antwort.angefordert, true);
    assert.equal(antwort.aenderbar, true);
    assert.equal(await da(join(ordner, 'anfrage')), true);
  } finally { for (const srv of [s.oeffentlich, s.verwaltung]) { srv.closeAllConnections(); srv.close(); } }
}));

test('kennt GitHub die laufende Version noch nicht, wird keine neue Version behauptet', () => mitOrdner(async (ordner, stand) => {
  const fetch = github([commit(B, 'Zwei'), commit(A, 'Eins')]);
  const neu = async (version) => { await stand({ version, laeuft: false, ok: true, meldung: '', zeit: '' }); return (await (await oeffneAktualisierung({ ordner, fetch })).status()).neu; };
  assert.equal(await neu(C), null);
  assert.equal(await neu(B), false);
  assert.equal(await neu(A), true);
}));
