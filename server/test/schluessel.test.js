import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, stat, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { createApp } from '../server.js';
import { oeffneSchluessel } from '../schluessel.js';

const GUT = 'sk-ant-api03-gueltig_fuer-tests';
const fehler = (s) => Anthropic.APIError.generate(s, { type: 'error', error: { type: 'x', message: 'x' } }, 'x', new Headers());
// Ersatz für den Anthropic-Client, der nur den Schlüssel GUT annimmt
const neuerClient = (apiKey) => ({ apiKey, models: { async list() { if (apiKey !== GUT) throw fehler(401); return { data: [] }; } } });

async function ordner(fn) {
  const d = await mkdtemp(join(tmpdir(), 'lpg-'));
  try { await fn(join(d, 'schluessel')); } finally { await rm(d, { recursive: true }); }
}
async function mitBeiden(ki, fn) {
  const s = createApp({ ki, log() {} });
  const adressen = [];
  for (const srv of [s.oeffentlich, s.verwaltung]) {
    await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    adressen.push('http://127.0.0.1:' + srv.address().port);
  }
  try { await fn(...adressen); } finally { for (const srv of [s.oeffentlich, s.verwaltung]) { srv.closeAllConnections(); srv.close(); } }
}
const setze = (base, schluessel, headers = {}) => fetch(base + '/api/schluessel', { method: 'PUT', headers: { 'content-type': 'application/json', origin: base, ...headers }, body: JSON.stringify({ schluessel }) });

test('gespeicherter Schlüssel gilt sofort, überlebt einen Neustart und hat Vorrang vor .env', () => ordner(async (datei) => {
  const ki = await oeffneSchluessel({ datei, umgebung: 'sk-ant-aus-env', neuerClient });
  assert.equal(ki.client.apiKey, 'sk-ant-aus-env');
  await ki.speichern('  ' + GUT + '\n');
  assert.equal(ki.client.apiKey, GUT);
  const neu = await oeffneSchluessel({ datei, umgebung: 'sk-ant-aus-env', neuerClient });
  assert.equal(neu.client.apiKey, GUT);
  assert.equal(neu.quelle, 'app');
  await neu.entfernen();
  assert.equal(neu.client.apiKey, 'sk-ant-aus-env');
  assert.equal(neu.quelle, 'env');
}));

test('die Schlüsseldatei ist nur für den Server lesbar', () => ordner(async (datei) => {
  await writeFile(datei, 'alt', { mode: 0o644 });
  const ki = await oeffneSchluessel({ datei, neuerClient });
  await ki.speichern(GUT);
  assert.equal((await stat(datei)).mode & 0o777, 0o600);
  assert.equal(await readFile(datei, 'utf8'), GUT);
}));

test('ein ungültiger Schlüssel wird abgelehnt und ersetzt den alten nicht', () => ordner(async (datei) => {
  const ki = await oeffneSchluessel({ datei, neuerClient });
  await ki.speichern(GUT);
  await assert.rejects(ki.speichern('sk-ant-falsch'), Anthropic.AuthenticationError);
  assert.equal(ki.client.apiKey, GUT);
  assert.equal(await readFile(datei, 'utf8'), GUT);
}));

test('Verwaltung: speichern, Status und entfernen, ohne den Schlüssel zurückzugeben', () => ordner(async (datei) => {
  const ki = await oeffneSchluessel({ datei, neuerClient });
  await mitBeiden(ki, async (_, verwaltung) => {
    assert.deepEqual(await (await fetch(verwaltung + '/api/schluessel')).json(), { quelle: null, aenderbar: true });
    const res = await setze(verwaltung, GUT);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { quelle: 'app', aenderbar: true });
    assert.ok(!text.includes(GUT));
    assert.deepEqual(await (await fetch(verwaltung + '/api/health')).json(), { ok: true, ki: true });
    const weg = await fetch(verwaltung + '/api/schluessel', { method: 'DELETE', headers: { origin: verwaltung } });
    assert.deepEqual(await weg.json(), { quelle: null, aenderbar: true });
  });
}));

test('im Netz ist der Schlüssel nicht änderbar', () => ordner(async (datei) => {
  const ki = await oeffneSchluessel({ datei, neuerClient });
  await mitBeiden(ki, async (oeffentlich) => {
    assert.deepEqual(await (await fetch(oeffentlich + '/api/schluessel')).json(), { quelle: null, aenderbar: false });
    assert.equal((await setze(oeffentlich, GUT)).status, 403);
    assert.equal((await fetch(oeffentlich + '/api/schluessel', { method: 'DELETE', headers: { origin: oeffentlich } })).status, 403);
    assert.equal(ki.client, null);
  });
}));

test('Verwaltung weist fremde Seiten, fremde Namen und unsinnige Werte ab', () => ordner(async (datei) => {
  const ki = await oeffneSchluessel({ datei, neuerClient });
  await mitBeiden(ki, async (_, verwaltung) => {
    assert.equal((await setze(verwaltung, GUT, { origin: 'http://boese.example' })).status, 403);
    assert.equal((await setze(verwaltung, GUT, { 'content-type': 'text/plain' })).status, 415);
    for (const s of ['', 'abc', 'sk-ant-a b', 5]) assert.equal((await setze(verwaltung, s)).status, 400, String(s));
    const falsch = await setze(verwaltung, 'sk-ant-falsch');
    assert.equal(falsch.status, 400);
    assert.equal((await falsch.json()).error.code, 'schluessel_ungueltig');
    // Auch IP-Adressen aus dem Netz gelten hier nicht, nur der Rechner selbst
    const port = new URL(verwaltung).port;
    const status = await new Promise((ok) => http.get({ port, host: '127.0.0.1', path: '/', headers: { host: '192.168.2.226:' + port } }, (r) => { r.resume(); ok(r.statusCode); }));
    assert.equal(status, 403);
    assert.equal(ki.client, null);
  });
}));
