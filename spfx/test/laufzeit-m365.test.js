import test from 'node:test';
import assert from 'node:assert/strict';
import { baueLaufzeit } from '../src/m365/laufzeit-m365.js';

function fakeSpeicher(start = null) {
  let wert = start;
  return { db: { tag: 'db' }, schluessel: { lies: async () => wert, setze: async (w) => { wert = w; }, loesche: async () => { wert = null; } }, wert: () => wert };
}
// antworten: Liste von Nachrichten oder Fehlern, wie client.beta.messages.stream sie liefert
function fakeClient(antworten, { modelsFehler = null } = {}) {
  const erzeugt = [];
  const neuerClient = (apiKey) => {
    erzeugt.push(apiKey);
    return {
      models: { list: async () => { if (modelsFehler) throw modelsFehler; return { data: [] }; } },
      beta: { messages: { stream() {
        const a = antworten.shift(); let onText = () => {};
        return {
          on(n, fn) { if (n === 'text') onText = fn; return this; },
          async finalMessage() { if (a instanceof Error) throw a; for (const b of a.content) if (b.type === 'text') onText(b.text); return a; },
        };
      } } },
    };
  };
  return { neuerClient, erzeugt };
}
const apiFehler = (status, name = 'APIError') => Object.assign(new Error('x'), { status, name });

test('sample ohne Schlüssel wirft kein_schluessel mit Hinweis auf Einstellungen', async () => {
  const rt = baueLaufzeit({ speicher: fakeSpeicher(), neuerClient: fakeClient([]).neuerClient });
  const sample = await rt.use('sample');
  await assert.rejects(sample('x'), (e) => e.code === 'kein_schluessel' && /Einstellungen/.test(e.message));
});

test('sample streamt Teiltexte an onText und liefert den Endtext', async () => {
  const { neuerClient, erzeugt } = fakeClient([{ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Hallo ' }, { type: 'text', text: 'Welt' }] }]);
  const rt = baueLaufzeit({ speicher: fakeSpeicher('sk-ant-123'), neuerClient });
  const teile = [];
  const r = await (await rt.use('sample'))('x', { onText: ({ text }) => teile.push(text) });
  assert.deepEqual(r, { text: 'Hallo Welt' });
  assert.deepEqual(teile, ['Hallo ', 'Hallo Welt']);
  assert.deepEqual(erzeugt, ['sk-ant-123']);
});

test('Fehler von Anthropic werden übersetzt', async () => {
  const faelle = [[apiFehler(401), 'schluessel_ungueltig'], [apiFehler(429), 'api_limit'], [apiFehler(402), 'guthaben'], [apiFehler(500), 'api_fehler'],
    [apiFehler(undefined, 'APIConnectionError'), 'keine_verbindung'], [new Error('abgerissen'), 'unterbrochen']];
  for (const [f, code] of faelle) {
    const rt = baueLaufzeit({ speicher: fakeSpeicher('sk-ant-1'), neuerClient: fakeClient([f]).neuerClient });
    await assert.rejects((await rt.use('sample'))('x'), { code }, code);
  }
});

test('speichern prüft Form und Schlüssel, bevor er im OneDrive landet', async () => {
  const sp = fakeSpeicher();
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([]).neuerClient });
  await assert.rejects(rt.einstellungen.speichern('falsch'), { code: 'ungueltig' });
  assert.equal(sp.wert(), null);
  const abgelehnt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([], { modelsFehler: apiFehler(401) }).neuerClient });
  await assert.rejects(abgelehnt.einstellungen.speichern('sk-ant-gut'), { code: 'schluessel_ungueltig' });
  assert.equal(sp.wert(), null);
  assert.deepEqual(await rt.einstellungen.speichern('  sk-ant-gut  '), { quelle: 'app', aenderbar: true });
  assert.equal(sp.wert(), 'sk-ant-gut');
});

test('status zeigt den Schlüssel nie, entfernen löscht ihn', async () => {
  const sp = fakeSpeicher('sk-ant-geheim');
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([]).neuerClient });
  const s = await rt.einstellungen.status();
  assert.deepEqual(s, { quelle: 'app', aenderbar: true });
  assert.ok(!JSON.stringify(s).includes('geheim'));
  assert.deepEqual(await rt.einstellungen.entfernen(), { quelle: null, aenderbar: true });
  assert.equal(sp.wert(), null);
  await assert.rejects((await rt.use('sample'))('x'), { code: 'kein_schluessel' });
});

test('ort ist onedrive, db und user kommen aus dem Speicher, keine Updates', async () => {
  const sp = fakeSpeicher();
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([]).neuerClient });
  assert.equal(rt.ort, 'onedrive');
  assert.equal(await rt.use('db'), sp.db);
  assert.equal(await (await rt.use('user')).id(), 'lokal');
  assert.equal(rt.einstellungen.version, undefined);
  assert.equal(rt.einstellungen.aktualisieren, undefined);
  assert.equal(await rt.use('gibtsnicht'), null);
});
