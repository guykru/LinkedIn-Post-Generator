import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import Anthropic from '@anthropic-ai/sdk';
import { createApp } from '../server.js';

// Ersatz für den Anthropic-Client: gibt vorbereitete Antworten zurück und merkt sich die Anfragen.
function fakeClient(antworten) {
  const anfragen = [];
  return {
    anfragen,
    beta: { messages: { stream(params) {
      anfragen.push(structuredClone(params));
      const a = antworten.shift();
      let onText = () => {};
      return {
        on(name, fn) { if (name === 'text') onText = fn; return this; },
        abort() {},
        async finalMessage() {
          if (a instanceof Error) throw a;
          for (const b of a.content) if (b.type === 'text') onText(b.text);
          return a;
        },
      };
    } } },
  };
}
const text = (t, stop_reason = 'end_turn') => ({ stop_reason, content: [{ type: 'text', text: t }] });

async function mitServer({ zugang = 'oeffentlich', ...opts }, fn) {
  const server = createApp(opts)[zugang];
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  try { await fn('http://127.0.0.1:' + port, port); } finally { server.closeAllConnections(); server.close(); }
}
async function frage(base, body, headers = {}) {
  const res = await fetch(base + '/api/sample', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const zeilen = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
  return { status: res.status, zeilen, ende: zeilen.at(-1) };
}
// node:http statt fetch, weil fetch den Host-Kopf nicht setzen lässt
function status(port, host) {
  return new Promise((ok, err) => http.get({ port, host: '127.0.0.1', path: '/', headers: { host } }, (r) => { r.resume(); ok(r.statusCode); }).on('error', err));
}

test('Startseite lädt die Laufzeit vor der App', () => mitServer({}, async (base) => {
  const res = await fetch(base + '/');
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.ok(html.indexOf('laufzeit.js') > 0 && html.indexOf('laufzeit.js') < html.indexOf('src="app.js"'));
}));

test('liefert nur die Dateien der App aus', () => mitServer({}, async (base) => {
  for (const p of ['/app.js', '/logic.js', '/style.css', '/laufzeit.js']) assert.equal((await fetch(base + p)).status, 200, p);
  for (const p of ['/package.json', '/server.js', '/.env', '/%2e%2e/server/server.js']) assert.equal((await fetch(base + p)).status, 404, p);
}));

test('die Schrift kommt vom eigenen Server, nicht von Google', () => mitServer({}, async (base) => {
  const html = await (await fetch(base + '/')).text();
  assert.ok(!html.includes('googleapis') && html.includes('href="schrift.css"'));
  const css = await fetch(base + '/schrift.css');
  assert.match(await css.text(), /schrift\/schibsted-grotesk\.woff2/);
  const schrift = await fetch(base + '/schrift/schibsted-grotesk.woff2');
  assert.equal(schrift.status, 200);
  assert.equal(schrift.headers.get('content-type'), 'font/woff2');
  assert.ok((await schrift.arrayBuffer()).byteLength > 10_000);
  assert.ok(!schrift.headers.get('content-security-policy').includes('google'));
}));

test('health meldet, ob ein Schlüssel da ist, ohne ihn zu verraten', async () => {
  await mitServer({}, async (base) => assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ok: true, ki: false }));
  await mitServer({ client: fakeClient([]) }, async (base) => assert.deepEqual(await (await fetch(base + '/api/health')).json(), { ok: true, ki: true }));
});

test('ohne Schlüssel kommt eine verständliche Meldung', () => mitServer({}, async (base) => {
  const { status: s, ende } = await frage(base, { prompt: 'Hallo' });
  assert.equal(s, 503);
  assert.equal(ende.error.code, 'kein_schluessel');
  assert.match(ende.error.message, /API-Schlüssel/);
}));

test('Text kommt in Stücken und am Ende ganz', () => {
  const client = fakeClient([text('Hallo Welt')]);
  return mitServer({ client }, async (base) => {
    const { zeilen, ende } = await frage(base, { prompt: 'Sag hallo' });
    assert.deepEqual(zeilen, [{ delta: 'Hallo Welt' }, { text: 'Hallo Welt' }]);
    assert.equal(ende.text, 'Hallo Welt');
    const p = client.anfragen[0];
    assert.equal(p.model, 'claude-fable-5-2');
    assert.deepEqual(p.messages, [{ role: 'user', content: 'Sag hallo' }]);
    assert.equal(p.tools, undefined);
  });
});

test('Websuche wird nur auf Wunsch mitgegeben, Text vor der Suche fällt weg', () => {
  const client = fakeClient([{ stop_reason: 'end_turn', content: [
    { type: 'text', text: 'Ich suche {mal}.' }, { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
    { type: 'web_search_tool_result', tool_use_id: 's1', content: [] }, { type: 'text', text: '{"themen":[]}' }] }]);
  return mitServer({ client }, async (base) => {
    const { ende } = await frage(base, { prompt: 'Themen', webSearch: true });
    assert.equal(ende.text, '{"themen":[]}');
    assert.deepEqual(ende.quellen, []);
    assert.equal(client.anfragen[0].tools[0].name, 'web_search');
  });
});

test('pausierte Antworten werden fortgesetzt', () => {
  const pause = { ...text('', 'pause_turn'), container: { id: 'c1' } };
  const client = fakeClient([pause, text('fertig')]);
  return mitServer({ client }, async (base) => {
    assert.equal((await frage(base, { prompt: 'x', webSearch: true })).ende.text, 'fertig');
    assert.deepEqual(client.anfragen[1].messages[1], { role: 'assistant', content: pause.content });
    assert.equal(client.anfragen[1].container, 'c1');
  });
});

test('Ablehnung und abgeschnittene Antwort werden zu Fehlern', () =>
  mitServer({ client: fakeClient([text('', 'refusal'), text('halb', 'max_tokens')]) }, async (base) => {
    assert.equal((await frage(base, { prompt: 'x' })).ende.error.code, 'abgelehnt');
    assert.equal((await frage(base, { prompt: 'x' })).ende.error.code, 'zu_lang');
  }));

test('Fehler der Schnittstelle werden übersetzt, ohne Einzelheiten preiszugeben', () => {
  const e = (s) => Anthropic.APIError.generate(s, { type: 'error', error: { type: 'x', message: 'geheim sk-ant-123' } }, 'geheim sk-ant-123', new Headers());
  return mitServer({ client: fakeClient([e(401), e(402), e(429), e(500)]), log() {} }, async (base) => {
    for (const code of ['schluessel_ungueltig', 'guthaben', 'api_limit', 'api_fehler']) {
      const { ende } = await frage(base, { prompt: 'x' });
      assert.equal(ende.error.code, code);
      assert.doesNotMatch(JSON.stringify(ende), /geheim/);
    }
  });
});

test('leere, zu grosse und fremde Anfragen werden abgewiesen', () => {
  const client = fakeClient([]);
  return mitServer({ client }, async (base) => {
    assert.equal((await frage(base, { prompt: '  ' })).status, 400);
    assert.equal((await frage(base, { prompt: 'x'.repeat(200_000) })).status, 413);
    assert.equal((await frage(base, { prompt: 'x' }, { origin: 'http://boese.example' })).status, 403);
    assert.equal((await frage(base, { prompt: 'x' }, { 'content-type': 'text/plain' })).status, 415);
    assert.equal(client.anfragen.length, 0);
  });
});

test('nur bekannte Namen und IP-Adressen als Host', () => mitServer({ hosts: ['surface-laptop.local'] }, async (_, port) => {
  assert.equal(await status(port, 'surface-laptop.local:8090'), 200);
  assert.equal(await status(port, '192.168.2.226:8090'), 200);
  assert.equal(await status(port, 'boese.example'), 403);
}));

test('Kostenbremse: höchstens so viele Aufrufe je Stunde wie erlaubt', () =>
  mitServer({ client: fakeClient([text('a'), text('b')]), maxProStunde: 1 }, async (base) => {
    assert.equal((await frage(base, { prompt: 'x' })).ende.text, 'a');
    const zweite = await frage(base, { prompt: 'x' });
    assert.equal(zweite.status, 429);
    assert.equal(zweite.ende.error.code, 'stundenlimit');
  }));

// ---------- Laufzeit im Browser ----------
async function laufzeit(zeilen) {
  const window = {};
  const body = new Blob([zeilen.map((z) => JSON.stringify(z) + '\n').join('')]).stream();
  const code = await readFile(new URL('../laufzeit.js', import.meta.url), 'utf8');
  vm.runInNewContext(code, { window, navigator: { clipboard: {} }, TextDecoder, Error, fetch: async () => ({ body, json: async () => zeilen[0] }) });
  return window.claude;
}

test('Laufzeit: sample meldet den wachsenden Text und liefert das Ergebnis', async () => {
  const sample = await (await laufzeit([{ delta: 'Grü' }, { delta: 'ezi' }, { text: 'Grüezi' }])).use('sample');
  const gesehen = [];
  const res = await sample('x', { onText: ({ text: t }) => gesehen.push(t) });
  assert.deepEqual(gesehen, ['Grü', 'Grüezi']);
  assert.equal(res.text, 'Grüezi');
  assert.equal((await sample.limits()).webSearch, true);
});

test('Laufzeit: die Adressen der Websuche kommen mit dem Ergebnis an', async () => {
  const sample = await (await laufzeit([{ text: '{}', quellen: ['https://a.ch/1'] }])).use('sample');
  assert.deepEqual([...(await sample('x', { webSearch: true })).quellen], ['https://a.ch/1']);
  const ohne = await (await laufzeit([{ text: '{}' }])).use('sample');
  assert.equal((await ohne('x')).quellen, undefined);
});

test('Laufzeit: Fehler vom Server kommen mit Meldung an, abgebrochene Antworten auch', async () => {
  const a = await (await laufzeit([{ error: { code: 'kein_schluessel', message: 'Es fehlt ein Schlüssel' } }])).use('sample');
  await assert.rejects(a('x'), { code: 'kein_schluessel', message: 'Es fehlt ein Schlüssel' });
  const b = await (await laufzeit([{ delta: 'halb' }])).use('sample');
  await assert.rejects(b('x'), /unterbrochen/);
});

test('Laufzeit: Profil und Entwürfe liegen auf dem Server', async () => {
  const c = await laufzeit([{ wert: { was: 'IT' }, werte: [{ id: 'e1' }] }]);
  const db = await c.use('db');
  assert.equal(await (await c.use('user')).id(), 'lokal');
  const dok = await db.doc('firma/profil').get();
  assert.equal(dok.exists, true);
  assert.equal(dok.data().was, 'IT');
  assert.deepEqual((await db.collection('data/users/lokal/lists/entwuerfe').get()).docs.map((d) => d.data().id), ['e1']);
  const leer = await (await (await laufzeit([{ wert: null }])).use('db')).doc('firma/profil').get();
  assert.equal(leer.exists, false);
});

test('Laufzeit: Einstellungen melden den Stand und reichen Fehler weiter', async () => {
  const c = await laufzeit([{ quelle: 'app', aenderbar: true }]);
  assert.equal((await c.einstellungen.status()).quelle, 'app');
  const f = await laufzeit([{ error: { code: 'schluessel_ungueltig', message: 'Ungültig' } }]);
  await assert.rejects(f.einstellungen.speichern('x'), { message: 'Ungültig' });
});

test('Laufzeit: Version abfragen und Update anfordern', async () => {
  const c = await laufzeit([{ angefordert: true }]);
  assert.equal((await c.einstellungen.version()).angefordert, true);
  assert.equal((await c.einstellungen.aktualisieren()).angefordert, true);
});
