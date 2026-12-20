import test from 'node:test';
import assert from 'node:assert/strict';
import { baueLaufzeit } from '../src/m365/laufzeit-m365.js';

function fakeSpeicher(start = null, { ki = null, verbrauch = null } = {}) {
  let wert = start;
  const datei = (anfang) => { let w = anfang; return { lies: async () => (w === null ? null : structuredClone(w)), setze: async (n) => { w = structuredClone(n); }, wert: () => w }; };
  return { db: { tag: 'db' }, schluessel: { lies: async () => wert, setze: async (w) => { wert = w; }, loesche: async () => { wert = null; } }, wert: () => wert,
    ki: datei(ki), verbrauch: datei(verbrauch) };
}
// antworten: Liste von Nachrichten oder Fehlern, wie client.beta.messages.stream sie liefert
function fakeClient(antworten, { modelsFehler = null } = {}) {
  const erzeugt = []; const anfragen = [];
  const neuerClient = (apiKey) => {
    erzeugt.push(apiKey);
    return {
      models: { list: async () => { if (modelsFehler) throw modelsFehler; return { data: [] }; } },
      beta: { messages: { stream(params) {
        anfragen.push(structuredClone(params));
        const a = antworten.shift(); let onText = () => {};
        return {
          on(n, fn) { if (n === 'text') onText = fn; return this; },
          async finalMessage() { if (a instanceof Error) throw a; for (const b of a.content) if (b.type === 'text') onText(b.text); return a; },
        };
      } } },
    };
  };
  return { neuerClient, erzeugt, anfragen };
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

const antwort = (text, usage = { input_tokens: 1000, output_tokens: 500 }) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }], usage });
const DEZ = () => new Date('2026-12-18T10:00:00Z');

test('jeder Aufruf wird mit Modell und Tokens im OneDrive gezählt, verbrauch zeigt die Kosten des Monats', async () => {
  const sp = fakeSpeicher('sk-ant-1');
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([antwort('a'), antwort('b')]).neuerClient, jetzt: DEZ });
  const sample = await rt.use('sample');
  await sample('x'); await sample('y');
  assert.deepEqual(sp.verbrauch.wert(), { '2026-12': { 'claude-fable-5-2': { aufrufe: 2, eingabe: 2000, ausgabe: 1000 } } });
  const v = await rt.einstellungen.verbrauch();
  assert.deepEqual([v.monat, v.aufrufe, v.eingabe, v.ausgabe, v.kosten, v.modell, v.monatslimit, v.aenderbar], ['2026-12', 2, 2000, 1000, 0.056, 'claude-fable-5-2', 20, true]);
  assert.equal(v.modelle.length, 4);
});

test('das gewählte Modell geht an Claude, Modell und Limit lassen sich nur gültig setzen', async () => {
  const sp = fakeSpeicher('sk-ant-1');
  const { neuerClient, anfragen } = fakeClient([antwort('a')]);
  const rt = baueLaufzeit({ speicher: sp, neuerClient, jetzt: DEZ });
  await assert.rejects(rt.einstellungen.setzeKi({ modell: 'gpt', monatslimit: 5 }), { code: 'ungueltig' });
  await assert.rejects(rt.einstellungen.setzeKi({ modell: 'claude-haiku-5-5', monatslimit: -1 }), { code: 'ungueltig' });
  const v = await rt.einstellungen.setzeKi({ modell: 'claude-haiku-5-5', monatslimit: 7.5 });
  assert.deepEqual([v.modell, v.monatslimit], ['claude-haiku-5-5', 7.5]);
  assert.deepEqual(sp.ki.wert(), { modell: 'claude-haiku-5-5', monatslimit: 7.5 });
  await (await rt.use('sample'))('x');
  assert.equal(anfragen[0].model, 'claude-haiku-5-5');
});

test('ist das Monatslimit erreicht, ruft die App Claude nicht mehr auf, im neuen Monat wieder', async () => {
  let zeit = DEZ();
  const sp = fakeSpeicher('sk-ant-1', { ki: { modell: 'claude-fable-5-2', monatslimit: 2 } });
  const teuer = { input_tokens: 100_000, output_tokens: 10_000 }; // 1.20 USD
  const { neuerClient, anfragen } = fakeClient([antwort('a', teuer), antwort('b', teuer), antwort('c', teuer)]);
  const rt = baueLaufzeit({ speicher: sp, neuerClient, jetzt: () => zeit });
  const sample = await rt.use('sample');
  await sample('1'); await sample('2');
  await assert.rejects(sample('3'), (e) => e.code === 'monatslimit' && /Einstellungen/.test(e.message));
  assert.equal(anfragen.length, 2);
  zeit = new Date('2027-01-01T08:00:00Z');
  assert.deepEqual(await sample('4'), { text: 'c' });
});

test('ohne gespeichertes Limit gelten 20 US-Dollar, ein Fehler mittendrin wird trotzdem gezählt', async () => {
  const sp = fakeSpeicher('sk-ant-1');
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([apiFehler(500)]).neuerClient, jetzt: DEZ });
  await assert.rejects((await rt.use('sample'))('Hallo '.repeat(100)), { code: 'api_fehler' });
  const v = await rt.einstellungen.verbrauch();
  assert.equal(v.monatslimit, 20);
  assert.equal(v.aufrufe, 1);
  assert.ok(v.eingabe > 0);
});

test('ist der Schlüssel auf einem anderen Gerät verschlüsselt, sagt die App das, statt «kein Schlüssel»', async () => {
  const sp = fakeSpeicher(null);
  sp.schluessel.anderesGeraet = async () => true;
  const rt = baueLaufzeit({ speicher: sp, neuerClient: fakeClient([]).neuerClient });
  assert.deepEqual(await rt.einstellungen.status(), { quelle: null, aenderbar: true, anderesGeraet: true });
  await assert.rejects((await rt.use('sample'))('x'), (e) => e.code === 'kein_schluessel' && /diesem Gerät/.test(e.message));
});

test('mit Websuche liefert sample auch die Adressen der Suchtreffer', async () => {
  const { neuerClient } = fakeClient([{ stop_reason: 'end_turn', content: [
    { type: 'server_tool_use' }, { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.ch/1' }] }, { type: 'text', text: '{}' }] }]);
  const sample = await baueLaufzeit({ speicher: fakeSpeicher('sk-ant-123'), neuerClient }).use('sample');
  assert.deepEqual(await sample('x', { webSearch: true }), { text: '{}', quellen: ['https://a.ch/1'] });
});
