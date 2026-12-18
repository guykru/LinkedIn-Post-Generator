import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.js';
import { oeffneDaten } from '../daten.js';
import { MODELLE, kostenUsd } from '../verbrauch.js';

function fakeClient(usage = { input_tokens: 1000, output_tokens: 500 }) {
  const anfragen = [];
  return { anfragen, beta: { messages: { stream(params) {
    anfragen.push(structuredClone(params));
    return { on() { return this; }, abort() {}, async finalMessage() { return { stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }], usage }; } };
  } } } };
}
async function mitApp(opts, fn) {
  const daten = oeffneDaten(':memory:');
  const app = createApp({ daten, log() {}, ...opts });
  const adressen = [];
  for (const srv of [app.oeffentlich, app.verwaltung]) { await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); adressen.push('http://127.0.0.1:' + srv.address().port); }
  try { await fn(adressen, daten); } finally { for (const srv of [app.oeffentlich, app.verwaltung]) { srv.closeAllConnections(); srv.close(); } daten.schliesse(); }
}
const json = { 'content-type': 'application/json' };
async function sample(base) {
  const res = await fetch(base + '/api/sample', { method: 'POST', headers: json, body: JSON.stringify({ prompt: 'Hallo' }) });
  return (await res.text()).trim().split('\n').map((z) => JSON.parse(z)).at(-1);
}
const verbrauch = async (base) => (await fetch(base + '/api/verbrauch')).json();
const setze = (base, body) => fetch(base + '/api/verbrauch', { method: 'PUT', headers: { ...json, origin: base }, body: JSON.stringify(body) });

test('kostenUsd rechnet Tokens mit den Preisen des Modells um', () => {
  assert.equal(kostenUsd('claude-fable-5-2', 1_000_000, 1_000_000), 48);
  assert.equal(kostenUsd('claude-haiku-5-5', 1_000_000, 0), 0.1);
  assert.equal(kostenUsd('unbekannt', 1000, 1000), 0);
  assert.deepEqual(Object.keys(MODELLE), ['claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5']);
});

test('jeder KI-Aufruf wird im laufenden Monat gezählt und in Kosten umgerechnet', () => mitApp({ client: fakeClient(), jetzt: () => new Date('2026-12-18T10:00:00Z') }, async ([a]) => {
  assert.deepEqual((({ monat, aufrufe, kosten, modell, monatslimit }) => ({ monat, aufrufe, kosten, modell, monatslimit }))(await verbrauch(a)), { monat: '2026-12', aufrufe: 0, kosten: 0, modell: 'claude-fable-5-2', monatslimit: 20 });
  await sample(a); await sample(a);
  const v = await verbrauch(a);
  assert.equal(v.aufrufe, 2);
  assert.equal(v.eingabe, 2000);
  assert.equal(v.ausgabe, 1000);
  assert.equal(v.kosten, 0.056);
  assert.equal(v.aenderbar, false);
}));

test('Modell und Monatslimit lassen sich nur auf dem Rechner selbst ändern und nur auf gültige Werte', () => mitApp({ client: fakeClient() }, async ([a, lokal]) => {
  assert.equal((await setze(a, { modell: 'claude-haiku-5-5', monatslimit: 5 })).status, 403);
  for (const w of [{ modell: 'gpt', monatslimit: 5 }, { modell: 'claude-haiku-5-5', monatslimit: -1 }, { modell: 'claude-haiku-5-5', monatslimit: 'viel' }, {}]) assert.equal((await setze(lokal, w)).status, 400, JSON.stringify(w));
  assert.equal((await setze(lokal, { modell: 'claude-haiku-5-5', monatslimit: 12.5 })).status, 200);
  const v = await verbrauch(lokal);
  assert.deepEqual([v.modell, v.monatslimit, v.aenderbar], ['claude-haiku-5-5', 12.5, true]);
}));

test('das gewählte Modell geht an Claude, Haiku ohne Ausweichmodell', async () => {
  const client = fakeClient();
  await mitApp({ client }, async ([a, lokal]) => {
    await sample(a);
    await setze(lokal, { modell: 'claude-haiku-5-5', monatslimit: 0 });
    await sample(a);
    assert.equal(client.anfragen[0].model, 'claude-fable-5-2');
    assert.equal(client.anfragen[0].fallbacks, 'default');
    assert.equal(client.anfragen[1].model, 'claude-haiku-5-5');
    assert.ok(!('fallbacks' in client.anfragen[1]) && !('betas' in client.anfragen[1]));
  });
});

test('ist das Monatslimit erreicht, schreibt die App nicht mehr, im neuen Monat wieder', async () => {
  let zeit = new Date('2026-12-18T10:00:00Z');
  const client = fakeClient({ input_tokens: 100_000, output_tokens: 10_000 }); // 1.20 USD je Aufruf mit Fable 5.2
  await mitApp({ client, jetzt: () => zeit }, async ([a, lokal]) => {
    await setze(lokal, { modell: 'claude-fable-5-2', monatslimit: 2 });
    assert.equal((await sample(a)).text, 'ok');
    assert.equal((await sample(a)).text, 'ok');
    const dritte = await sample(a);
    assert.equal(dritte.error.code, 'monatslimit');
    assert.equal(client.anfragen.length, 2);
    zeit = new Date('2027-01-01T08:00:00Z');
    assert.equal((await sample(a)).text, 'ok');
    assert.equal((await verbrauch(a)).monat, '2027-01');
  });
});

// Strom, der mitten im Schreiben abbricht. stand ist, was die Schnittstelle bis dahin über den Verbrauch gemeldet hat.
function abbrechenderClient(stand) {
  return { beta: { messages: { stream(_, { signal } = {}) {
    let onText = () => {};
    return {
      on(name, fn) { if (name === 'text') onText = fn; return this; }, abort() {},
      get currentMessage() { return stand ? { usage: stand } : undefined; },
      finalMessage() {
        onText('x'.repeat(2000));
        return new Promise((_, nein) => signal.addEventListener('abort', () => nein(Object.assign(new Error('abgebrochen'), { name: 'APIUserAbortError' }))));
      },
    };
  } } } };
}
async function abbrechen(base) {
  const steuerung = new AbortController();
  const res = await fetch(base + '/api/sample', { method: 'POST', headers: json, body: JSON.stringify({ prompt: 'Hallo '.repeat(200) }), signal: steuerung.signal });
  const leser = res.body.getReader();
  await leser.read(); // erstes Stück ist da
  steuerung.abort();
  await new Promise((ok) => setTimeout(ok, 100));
}

// Wie die echte Schnittstelle: Die Ausgabe-Tokens stehen erst am Ende der Antwort im gemeldeten Stand, beim Abbruch also fast 0.
test('ein abgebrochener Aufruf bucht die gemeldete Eingabe und die bereits geschriebene Ausgabe', () => mitApp({ client: abbrechenderClient({ input_tokens: 1000, output_tokens: 1 }) }, async ([a]) => {
  await abbrechen(a);
  const v = await verbrauch(a);
  assert.deepEqual([v.aufrufe, v.eingabe, v.ausgabe], [1, 1000, 500]);
}));

test('fehlt jede Meldung zum Verbrauch, wird ein abgebrochener Aufruf geschätzt und trotzdem gebucht', () => mitApp({ client: abbrechenderClient(null) }, async ([a]) => {
  await abbrechen(a);
  const v = await verbrauch(a);
  assert.equal(v.aufrufe, 1);
  assert.ok(v.eingabe >= 300, 'Auftrag mit 1200 Zeichen zählt als mindestens 300 Tokens');
  assert.ok(v.ausgabe > 0);
}));

test('ohne gespeichertes Monatslimit gilt ein Standardlimit von 20 US-Dollar, 0 schaltet es bewusst ab', () => mitApp({ client: fakeClient() }, async ([a, lokal]) => {
  assert.equal((await verbrauch(a)).monatslimit, 20);
  await setze(lokal, { modell: 'claude-fable-5-2', monatslimit: 0 });
  assert.equal((await verbrauch(a)).monatslimit, 0);
}));
