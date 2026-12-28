import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { oeffneDaten } from '../daten.js';

const PROFIL = 'firma/profil', LISTE = 'data/users/lokal/lists/entwuerfe';
const entwurf = (id, text = 'Hallo') => ({ id, erstellt: '2026-12-18T10:00:00Z', titel: 'T', varianten: [{ titel: 'V1', text }], pruefen: [] });

async function mitServer(fn) {
  const d = await mkdtemp(join(tmpdir(), 'lpg-'));
  const datei = join(d, 'daten.db');
  const starte = async () => {
    const daten = oeffneDaten(datei);
    const s = createApp({ daten, log() {} });
    const adressen = [];
    for (const srv of [s.oeffentlich, s.verwaltung]) { await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); adressen.push('http://127.0.0.1:' + srv.address().port); }
    return { adressen, async stopp() { for (const srv of [s.oeffentlich, s.verwaltung]) { srv.closeAllConnections(); srv.close(); } daten.schliesse(); } };
  };
  try { await fn(starte); } finally { await rm(d, { recursive: true }); }
}
async function ruf(base, method, pfad, body, headers = {}) {
  const res = await fetch(base + '/api/daten/' + pfad, { method, headers: { origin: base, ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: await res.json() };
}

test('was ein Gerät speichert, sieht das andere, auch nach einem Neustart', () => mitServer(async (starte) => {
  let s = await starte();
  const [a, b] = s.adressen;
  assert.deepEqual((await ruf(a, 'GET', PROFIL)).json, { wert: null });
  assert.equal((await ruf(a, 'PUT', PROFIL, { was: 'IT', wen: 'KMU', tabu: '' })).status, 200);
  await ruf(a, 'PUT', LISTE + '/e1', entwurf('e1'));
  await ruf(b, 'PUT', LISTE + '/e2', entwurf('e2'));
  await ruf(b, 'PUT', LISTE + '/e1', entwurf('e1', 'Neu'));
  await s.stopp();
  s = await starte();
  const [c] = s.adressen;
  assert.deepEqual((await ruf(c, 'GET', PROFIL)).json.wert, { was: 'IT', wen: 'KMU', tabu: '' });
  const liste = (await ruf(c, 'GET', LISTE)).json.werte;
  assert.deepEqual(liste.map((x) => [x.id, x.varianten[0].text]).sort(), [['e1', 'Neu'], ['e2', 'Hallo']]);
  await ruf(c, 'DELETE', LISTE + '/e1');
  assert.deepEqual((await ruf(c, 'GET', LISTE)).json.werte.map((x) => x.id), ['e2']);
  await s.stopp();
}));

test('unbekannte Pfade, kaputte Entwürfe und fremde Seiten werden abgewiesen', () => mitServer(async (starte) => {
  const s = await starte();
  const [a] = s.adressen;
  try {
    for (const p of ['firma/anderes', 'data/users/x/einstellungen', LISTE + '/../../x', LISTE + '/e%2f1']) assert.equal((await ruf(a, 'PUT', p, {})).status, 404, p);
    for (const w of [null, [], 'x', { id: 'e1' }, entwurf('anders'), { ...entwurf('e1'), varianten: [] }, { ...entwurf('e1'), varianten: [{ text: 5 }] }, { ...entwurf('e1'), pruefen: null }]) assert.equal((await ruf(a, 'PUT', LISTE + '/e1', w)).status, 400, JSON.stringify(w));
    assert.equal((await ruf(a, 'PUT', PROFIL, { was: 5 })).status, 400);
    assert.equal((await ruf(a, 'PUT', PROFIL, { was: 'x' }, { origin: 'http://boese.example' })).status, 403);
    assert.equal((await ruf(a, 'DELETE', PROFIL, undefined, { origin: 'http://boese.example' })).status, 403);
    assert.equal((await ruf(a, 'PUT', LISTE, {})).status, 405);
    assert.deepEqual((await ruf(a, 'GET', LISTE)).json.werte, []);
  } finally { await s.stopp(); }
}));

test('Einstellungen werden bereinigt gespeichert: Unbekanntes fällt weg, Kaputtes wird zur Vorgabe', () => mitServer(async (starte) => {
  const s = await starte();
  const [a] = s.adressen;
  try {
    const E = 'firma/einstellungen';
    assert.deepEqual((await ruf(a, 'GET', E)).json, { wert: null });
    assert.equal((await ruf(a, 'PUT', E, { ton: 'Lustig', emojis: 'quatsch', signatur: 'Mehr auf flexunite.ch', fremd: 1 })).status, 200);
    const wert = (await ruf(a, 'GET', E)).json.wert;
    assert.equal(wert.ton, 'Lustig');
    assert.equal(wert.emojis, 'keine');
    assert.equal(wert.signatur, 'Mehr auf flexunite.ch');
    assert.equal(wert.hashtagZahl, 3);
    assert.ok(!('fremd' in wert));
    for (const w of [null, [], 'x']) assert.equal((await ruf(a, 'PUT', E, w)).status, 400, JSON.stringify(w));
  } finally { await s.stopp(); }
}));

test('die Gründlichkeit gilt für alle Geräte und nimmt nur bekannte Stufen an', () => mitServer(async (starte) => {
  const s = await starte();
  const [a, b] = s.adressen;
  try {
    for (const g of ['Hoch', 'Niedrig', 'Mittel']) assert.equal((await ruf(a, 'PUT', 'einstellungen/ki', { gruendlichkeit: g })).status, 200, g);
    assert.deepEqual((await ruf(b, 'GET', 'einstellungen/ki')).json.wert, { gruendlichkeit: 'Mittel' });
    for (const w of [null, {}, { gruendlichkeit: 'max' }, { gruendlichkeit: 5 }, { gruendlichkeit: 'Hoch', mehr: 'x' }]) assert.equal((await ruf(a, 'PUT', 'einstellungen/ki', w)).status, 400, JSON.stringify(w));
  } finally { await s.stopp(); }
}));

test('die Ideen-Box liegt auf dem Server und nimmt nur gültige Ideen an', () => mitServer(async (starte) => {
  const s = await starte();
  const [a, b] = s.adressen;
  const pfad = 'data/users/lokal/ideen';
  assert.equal((await ruf(a, 'PUT', pfad, { ideen: [{ id: 'i1', text: 'MFA nach Handywechsel', erstellt: '2026-12-23' }] })).status, 200);
  assert.deepEqual((await ruf(b, 'GET', pfad)).json.wert.ideen.map((i) => i.text), ['MFA nach Handywechsel']);
  assert.equal((await ruf(a, 'PUT', pfad, { ideen: [{ id: 'i1', text: 5 }] })).status, 400);
  await s.stopp();
}));

// Fünfte Prüfung: Ideen einzeln, Autopilot-Lauf nur einmal pro Woche
test('zwei Geräte überschreiben sich ihre Ideen nicht', () => mitServer(async (starte) => {
  const s = await starte();
  const [a, b] = s.adressen;
  const IDEEN = 'data/users/lokal/lists/ideen';
  const idee = (id, mehr = {}) => ({ id, text: 'Idee ' + id, erstellt: 'x', ...mehr });
  try {
    await ruf(a, 'PUT', IDEEN + '/i1', idee('i1'));
    await ruf(a, 'PUT', IDEEN + '/i2', idee('i2'));
    await ruf(b, 'PUT', IDEEN + '/i1', idee('i1', { verwendet: '2026-12-28' }));
    const werte = (await ruf(a, 'GET', IDEEN)).json.werte;
    assert.deepEqual(werte.sort((x, y) => x.id.localeCompare(y.id)), [idee('i1', { verwendet: '2026-12-28' }), idee('i2')]);
    assert.deepEqual((await ruf(a, 'GET', LISTE)).json.werte, [], 'Ideen erscheinen nicht unter den Entwürfen');
  } finally { await s.stopp(); }
}));

test('mit if-none-match wird nur angelegt, was es noch nicht gibt', () => mitServer(async (starte) => {
  const s = await starte();
  const [a, b] = s.adressen;
  const pfad = 'data/users/lokal/lists/autopilot/2026-12-28';
  const wert = (zeit) => ({ woche: '2026-12-28', zeit });
  try {
    const r = await Promise.all([a, b].map((x, i) => ruf(x, 'PUT', pfad, wert('z' + i), { 'if-none-match': '*' })));
    assert.deepEqual(r.map((x) => x.json.neu).sort(), [false, true]);
    assert.equal((await ruf(a, 'GET', pfad)).json.wert.zeit, 'z' + r.findIndex((x) => x.json.neu));
  } finally { await s.stopp(); }
}));
