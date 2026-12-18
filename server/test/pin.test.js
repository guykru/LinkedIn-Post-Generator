import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.js';
import { oeffneDaten } from '../daten.js';
import { oeffnePin } from '../pin.js';

async function mitPin(fn, jetzt = Date.now) {
  const d = await mkdtemp(join(tmpdir(), 'lpg-pin-'));
  try { await fn(await oeffnePin({ datei: join(d, 'pin'), jetzt }), join(d, 'pin')); } finally { await rm(d, { recursive: true }); }
}

test('PIN: richtige PIN gibt ein Zeichen, das gültig bleibt, falsche nicht', () => mitPin(async (pin, datei) => {
  assert.equal(pin.gesetzt(), false);
  await pin.setze('4711');
  assert.equal(pin.gesetzt(), true);
  assert.equal(pin.anmelden('0000').zeichen, undefined);
  const { zeichen } = pin.anmelden('4711');
  assert.ok(zeichen);
  assert.equal(pin.gueltig(zeichen), true);
  assert.equal(pin.gueltig(zeichen + 'x'), false);
  assert.equal(pin.gueltig(''), false);
  // Übersteht einen Neustart
  const neu = await oeffnePin({ datei });
  assert.equal(neu.gesetzt(), true);
  assert.equal(neu.gueltig(zeichen), true);
  // Eine neue PIN macht alte Zeichen ungültig
  await neu.setze('1234');
  assert.equal(neu.gueltig(zeichen), false);
  await neu.entferne();
  assert.equal(neu.gesetzt(), false);
}));

test('PIN: nach fünf falschen Versuchen ist 15 Minuten Pause, auch für die richtige PIN', async () => {
  let zeit = 1_000_000;
  await mitPin(async (pin) => {
    await pin.setze('4711');
    for (let i = 0; i < 5; i++) assert.equal(pin.anmelden('0000').gesperrt, false);
    assert.equal(pin.anmelden('4711').gesperrt, true);
    assert.equal(pin.anmelden('4711').zeichen, undefined);
    zeit += 15 * 60_000 + 1;
    assert.ok(pin.anmelden('4711').zeichen);
  }, () => zeit);
});

test('PIN: falsche Versuche eines Geräts sperren andere Geräte nicht', async () => {
  await mitPin(async (pin) => {
    await pin.setze('4711');
    for (let i = 0; i < 5; i++) pin.anmelden('0000', '10.0.0.9');
    assert.equal(pin.anmelden('4711', '10.0.0.9').gesperrt, true);
    assert.ok(pin.anmelden('4711', '10.0.0.5').zeichen);
  });
});

// Hinter Docker Desktop kommen oft alle Geräte mit derselben Adresse an. Dann darf eine richtige Anmeldung
// die Fehlversuche anderer nicht löschen, und für alle zusammen gilt eine feste Obergrenze.
test('PIN: alle Geräte zusammen haben höchstens 30 Fehlversuche pro Stunde, eine richtige Anmeldung setzt das nicht zurück', async () => {
  let zeit = 1_000_000;
  await mitPin(async (pin) => {
    await pin.setze('4711');
    for (let runde = 0; runde < 7; runde++) {
      for (let i = 0; i < 4; i++) pin.anmelden('0000', '172.17.0.1');
      if (runde < 6) assert.ok(pin.anmelden('4711', '172.17.0.1').zeichen, 'Runde ' + runde);
      zeit += 60_000;
    }
    // 28 Fehlversuche, zwei weitere von einem anderen Gerät erreichen die Grenze
    pin.anmelden('0000', '10.0.0.7'); pin.anmelden('0000', '10.0.0.7');
    assert.equal(pin.anmelden('4711', '10.0.0.8').gesperrt, true);
    assert.equal(pin.anmelden('4711', '172.17.0.1').gesperrt, true);
    zeit += 3_600_000;
    assert.ok(pin.anmelden('4711', '10.0.0.8').zeichen);
  }, () => zeit);
});

test('PIN: jede weitere Sperre desselben Geräts dauert doppelt so lang', async () => {
  let zeit = 1_000_000;
  await mitPin(async (pin) => {
    await pin.setze('4711');
    const fuenfFalsche = () => { for (let i = 0; i < 5; i++) pin.anmelden('0000', 'x'); };
    fuenfFalsche();
    zeit += 15 * 60_000 + 1;
    fuenfFalsche(); // zweite Sperre: 30 Minuten
    zeit += 15 * 60_000 + 1;
    assert.equal(pin.anmelden('4711', 'x').gesperrt, true);
    zeit += 15 * 60_000;
    assert.ok(pin.anmelden('4711', 'x').zeichen);
  }, () => zeit);
});

test('PIN: eine beschädigte PIN-Datei lässt den Schutz an, bis auf dem Rechner eine neue PIN gesetzt ist', async () => {
  const d = await mkdtemp(join(tmpdir(), 'lpg-pin-'));
  try {
    await writeFile(join(d, 'pin'), '{kaputt');
    const meldungen = [];
    const pin = await oeffnePin({ datei: join(d, 'pin'), log: (m) => meldungen.push(m) });
    assert.equal(pin.gesetzt(), true);
    assert.equal(pin.defekt(), true);
    assert.equal(pin.anmelden('4711').zeichen, undefined);
    assert.match(meldungen.join(), /PIN-Datei/);
    await pin.setze('4711');
    assert.equal(pin.defekt(), false);
    assert.ok(pin.anmelden('4711').zeichen);
  } finally { await rm(d, { recursive: true }); }
});

test('PIN: ein Zeichen läuft nach 30 Tagen ab', async () => {
  let zeit = 1_000_000;
  await mitPin(async (pin) => {
    await pin.setze('4711');
    const { zeichen } = pin.anmelden('4711');
    zeit += 29 * 86_400_000; assert.equal(pin.gueltig(zeichen), true);
    zeit += 2 * 86_400_000; assert.equal(pin.gueltig(zeichen), false);
  }, () => zeit);
});

async function mitApp(fn) {
  const d = await mkdtemp(join(tmpdir(), 'lpg-pin-'));
  const daten = oeffneDaten(':memory:');
  const pin = await oeffnePin({ datei: join(d, 'pin') });
  const app = createApp({ daten, pin, log() {} });
  const adressen = [];
  for (const srv of [app.oeffentlich, app.verwaltung]) { await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); adressen.push('http://127.0.0.1:' + srv.address().port); }
  try { await fn(adressen); } finally { for (const srv of [app.oeffentlich, app.verwaltung]) { srv.closeAllConnections(); srv.close(); } daten.schliesse(); await rm(d, { recursive: true }); }
}
const ruf = (base, method, pfad, body, headers = {}) => fetch(base + pfad, { method, headers: { origin: base, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body && JSON.stringify(body) });

test('mit PIN sind die Daten im Netz erst nach der Anmeldung erreichbar, auf dem Rechner selbst immer', () => mitApp(async ([a, lokal]) => {
  // Ohne PIN bleibt das Netz aussen vor: sonst könnte jedes Gerät den Schlüssel nutzen
  assert.deepEqual(await (await ruf(a, 'GET', '/api/pin')).json(), { gesetzt: false, angemeldet: false, aenderbar: false });
  for (const [m, p, b] of [['GET', '/api/daten/firma/profil'], ['POST', '/api/sample', { prompt: 'x' }]]) {
    const res = await ruf(a, m, p, b);
    assert.equal(res.status, 403, p);
    assert.equal((await res.json()).error.code, 'pin_fehlt');
  }
  assert.equal((await ruf(lokal, 'GET', '/api/daten/firma/profil')).status, 200);
  assert.equal((await ruf(a, 'PUT', '/api/pin', { pin: '4711' })).status, 403);
  for (const p of ['12', 'abcd', '1234567890123', 4711]) assert.equal((await ruf(lokal, 'PUT', '/api/pin', { pin: p })).status, 400, String(p));
  assert.equal((await ruf(lokal, 'PUT', '/api/pin', { pin: '4711' })).status, 200);

  assert.deepEqual(await (await ruf(a, 'GET', '/api/pin')).json(), { gesetzt: true, angemeldet: false, aenderbar: false });
  for (const [m, p] of [['GET', '/api/daten/firma/profil'], ['GET', '/api/verbrauch'], ['GET', '/api/schluessel'], ['GET', '/api/aktualisierung']]) {
    const res = await ruf(a, m, p);
    assert.equal(res.status, 401, p);
    assert.equal((await res.json()).error.code, 'pin_noetig');
  }
  const gesperrt = await ruf(a, 'POST', '/api/sample', { prompt: 'x' });
  assert.equal(gesperrt.status, 401);
  // Die Seite selbst und die Statusprüfung bleiben erreichbar, sonst käme niemand zur Anmeldung
  for (const p of ['/', '/app.js', '/api/health']) assert.equal((await ruf(a, 'GET', p)).status, 200, p);
  assert.equal((await ruf(lokal, 'GET', '/api/daten/firma/profil')).status, 200);

  assert.equal((await ruf(a, 'POST', '/api/pin', { pin: '0000' })).status, 403);
  const ok = await ruf(a, 'POST', '/api/pin', { pin: '4711' });
  assert.equal(ok.status, 200);
  const cookie = ok.headers.get('set-cookie');
  assert.match(cookie, /^lpg_pin=[^;]+; .*HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  const kopf = { cookie: cookie.split(';')[0] };
  assert.equal((await ruf(a, 'GET', '/api/daten/firma/profil', undefined, kopf)).status, 200);
  assert.deepEqual(await (await ruf(a, 'GET', '/api/pin', undefined, kopf)).json(), { gesetzt: true, angemeldet: true, aenderbar: false });

  assert.equal((await ruf(lokal, 'DELETE', '/api/pin')).status, 200);
  assert.equal((await ruf(a, 'GET', '/api/daten/firma/profil', undefined, kopf)).status, 403);
}));

test('zu viele falsche PINs: der Server bremst mit Status 429', () => mitApp(async ([a, lokal]) => {
  await ruf(lokal, 'PUT', '/api/pin', { pin: '4711' });
  for (let i = 0; i < 5; i++) assert.equal((await ruf(a, 'POST', '/api/pin', { pin: '0000' })).status, 403);
  assert.equal((await ruf(a, 'POST', '/api/pin', { pin: '4711' })).status, 429);
}));
