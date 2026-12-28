import test from 'node:test';
import assert from 'node:assert/strict';
import { oeffneSpeicher } from '../src/m365/speicher.js';
import { neuerGeraeteschluessel } from '../src/m365/tresor.js';

// Ersatz für Microsoft Graph: Dateien im App-Ordner als Map
function fakeGraph({ status = null, seite = 0 } = {}) {
  const dateien = new Map();
  let laufend = 0; const stat = { hoechstens: 0 };
  const fehler = (statusCode) => Object.assign(new Error('Graph ' + statusCode), { statusCode });
  const name = (url) => decodeURIComponent(url.match(/approot:\/(.+?):\//)[1]);
  // Wie Graph: Listen kommen seitenweise mit @odata.nextLink, wenn seite gesetzt ist
  const liste = (ordner, ab) => {
    const kinder = [...dateien.keys()].filter((k) => k.startsWith(ordner) && !k.slice(ordner.length).includes('/'));
    if (!kinder.length) throw fehler(404);
    const bis = seite ? ab + seite : kinder.length;
    const antwort = { value: kinder.slice(ab, bis).map((k) => ({ name: k.slice(ordner.length) })) };
    if (bis < kinder.length) antwort['@odata.nextLink'] = 'https://graph.microsoft.com/v1.0/naechste?ordner=' + encodeURIComponent(ordner) + '&ab=' + bis;
    return antwort;
  };
  return {
    dateien, stat,
    async get(url) {
      if (status) throw fehler(status);
      if (url.startsWith('https://graph.microsoft.com/v1.0/naechste?')) {
        const q = new URL(url).searchParams;
        return liste(q.get('ordner'), Number(q.get('ab')));
      }
      if (url.endsWith(':/children')) return liste(name(url) + '/', 0);
      if (!dateien.has(name(url))) throw fehler(404);
      laufend++; stat.hoechstens = Math.max(stat.hoechstens, laufend);
      await new Promise((ok) => setTimeout(ok, 1));
      laufend--;
      return JSON.parse(dateien.get(name(url)));
    },
    async put(url, body) {
      if (status) throw fehler(status);
      // Wie Graph: mit conflictBehavior=fail wird nie überschrieben
      if (url.includes('conflictBehavior=fail') && dateien.has(name(url))) throw fehler(409);
      dateien.set(name(url), body);
    },
    async delete(url) { if (status) throw fehler(status); if (!dateien.delete(name(url))) throw fehler(404); },
  };
}
const entwurf = (id) => ({ id, pruefen: ['Zahl prüfen'], varianten: [{ text: 'Hallo' }] });
const ENTWUERFE = 'data/users/lokal/lists/entwuerfe';

test('get auf fehlende Datei ergibt exists false', async () => {
  const { db } = oeffneSpeicher(fakeGraph());
  const d = await db.doc('firma/profil').get();
  assert.equal(d.exists, false);
  assert.equal(d.data(), null);
});

test('set dann get liefert denselben Wert, im Ordner linkedin-post-generator', async () => {
  const graph = fakeGraph();
  const { db } = oeffneSpeicher(graph);
  await db.doc('firma/profil').set({ was: 'IT', wen: 'KMU', tabu: '' });
  assert.deepEqual((await db.doc('firma/profil').get()).data(), { was: 'IT', wen: 'KMU', tabu: '' });
  assert.ok([...graph.dateien.keys()].every((k) => k.startsWith('linkedin-post-generator/')));
});

test('collection entwuerfe listet alle Entwürfe, delete entfernt einen', async () => {
  const { db } = oeffneSpeicher(fakeGraph());
  assert.deepEqual((await db.collection(ENTWUERFE).get()).docs, []);
  await db.doc(ENTWUERFE + '/a1').set(entwurf('a1'));
  await db.doc(ENTWUERFE + '/b2').set(entwurf('b2'));
  await db.doc('firma/profil').set({ was: 'IT', wen: '', tabu: '' });
  const ids = (await db.collection(ENTWUERFE).get()).docs.map((d) => d.data().id).sort();
  assert.deepEqual(ids, ['a1', 'b2']);
  await db.doc(ENTWUERFE + '/a1').delete();
  assert.deepEqual((await db.collection(ENTWUERFE).get()).docs.map((d) => d.data().id), ['b2']);
  await db.doc(ENTWUERFE + '/a1').delete(); // schon weg: kein Fehler
});

test('unbekannter Pfad und ungültiger Entwurf werden mit code ungueltig abgewiesen', async () => {
  const graph = fakeGraph();
  const { db } = oeffneSpeicher(graph);
  await assert.rejects(db.doc('../geheim').set({}), { code: 'ungueltig' });
  await assert.rejects(db.doc('firma/profil').set({ was: 1 }), { code: 'ungueltig' });
  await assert.rejects(db.doc(ENTWUERFE + '/x1').set({ id: 'anders', pruefen: [], varianten: [{ text: 'a' }] }), { code: 'ungueltig' });
  await assert.rejects(db.collection('data/users/fremd/lists/x').get(), { code: 'ungueltig' });
  assert.equal(graph.dateien.size, 0);
});

test('403 ergibt keine_freigabe mit Hinweis auf den API-Zugriff', async () => {
  const { db, schluessel } = oeffneSpeicher(fakeGraph({ status: 403 }));
  const erwartet = { code: 'keine_freigabe', message: 'Die Verwaltung muss im SharePoint Admin Center unter API-Zugriff die Berechtigung Files.ReadWrite.AppFolder bestätigen.' };
  await assert.rejects(db.doc('firma/profil').get(), erwartet);
  await assert.rejects(schluessel.lies(), erwartet);
});

test('anderer Graph-Fehler ergibt keine_verbindung', async () => {
  const { db } = oeffneSpeicher(fakeGraph({ status: 500 }));
  await assert.rejects(db.doc('firma/profil').get(), { code: 'keine_verbindung' });
});

test('schluessel: lies ohne Datei ergibt null, setze und loesche', async () => {
  const { schluessel } = oeffneSpeicher(fakeGraph());
  assert.equal(await schluessel.lies(), null);
  await schluessel.setze('sk-ant-abc');
  assert.equal(await schluessel.lies(), 'sk-ant-abc');
  await schluessel.loesche();
  assert.equal(await schluessel.lies(), null);
  await schluessel.loesche();
});

test('collection entwuerfe lädt alle Seiten der Liste, nicht nur die erste', async () => {
  const graph = fakeGraph({ seite: 3 });
  const { db } = oeffneSpeicher(graph);
  for (let i = 0; i < 8; i++) await db.doc(ENTWUERFE + '/e' + i).set(entwurf('e' + i));
  const r = await db.collection(ENTWUERFE).get();
  assert.equal(r.docs.length, 8);
  assert.equal(r.uebersprungen, 0);
});

test('collection entwuerfe holt die Dateien in kleinen Gruppen, nicht alle gleichzeitig', async () => {
  const graph = fakeGraph();
  const { db } = oeffneSpeicher(graph);
  for (let i = 0; i < 20; i++) await db.doc(ENTWUERFE + '/e' + i).set(entwurf('e' + i));
  assert.equal((await db.collection(ENTWUERFE).get()).docs.length, 20);
  assert.ok(graph.stat.hoechstens <= 5, 'höchstens 5 gleichzeitig, waren ' + graph.stat.hoechstens);
});

test('eine unlesbare Datei wird übersprungen und gemeldet, die anderen kommen trotzdem', async () => {
  const graph = fakeGraph();
  const { db } = oeffneSpeicher(graph);
  await db.doc(ENTWUERFE + '/a1').set(entwurf('a1'));
  graph.dateien.set('linkedin-post-generator/entwuerfe/kaputt.json', '{nicht json');
  const r = await db.collection(ENTWUERFE).get();
  assert.deepEqual(r.docs.map((d) => d.data().id), ['a1']);
  assert.equal(r.uebersprungen, 1);
});

test('ki und verbrauch liegen als eigene Dateien im App-Ordner', async () => {
  const graph = fakeGraph();
  const { ki, verbrauch } = oeffneSpeicher(graph);
  assert.equal(await ki.lies(), null);
  await ki.setze({ modell: 'claude-haiku-5-5', monatslimit: 5 });
  assert.deepEqual(await ki.lies(), { modell: 'claude-haiku-5-5', monatslimit: 5 });
  await verbrauch.setze({ '2026-12': { 'claude-haiku-5-5': { aufrufe: 1, eingabe: 10, ausgabe: 5 } } });
  assert.deepEqual(await verbrauch.lies(), { '2026-12': { 'claude-haiku-5-5': { aufrufe: 1, eingabe: 10, ausgabe: 5 } } });
  assert.ok(graph.dateien.has('linkedin-post-generator/ki.json') && graph.dateien.has('linkedin-post-generator/verbrauch.json'));
});

test('mit Geräteschlüssel liegt der Anthropic-Schlüssel nur verschlüsselt im OneDrive', async () => {
  const graph = fakeGraph();
  const k = await neuerGeraeteschluessel();
  const { schluessel } = oeffneSpeicher(graph, { geraeteschluessel: async () => k });
  await schluessel.setze('sk-ant-geheim');
  const roh = graph.dateien.get('linkedin-post-generator/schluessel.json');
  assert.ok(!roh.includes('geheim'));
  assert.equal(await schluessel.lies(), 'sk-ant-geheim');
});

test('ein noch lesbar gespeicherter Schlüssel wird beim Lesen verschlüsselt', async () => {
  const graph = fakeGraph();
  await oeffneSpeicher(graph).schluessel.setze('sk-ant-alt');
  const k = await neuerGeraeteschluessel();
  const { schluessel } = oeffneSpeicher(graph, { geraeteschluessel: async () => k });
  assert.equal(await schluessel.lies(), 'sk-ant-alt');
  assert.ok(!graph.dateien.get('linkedin-post-generator/schluessel.json').includes('sk-ant-alt'));
  assert.equal(await schluessel.lies(), 'sk-ant-alt');
});

test('auf einem anderen Gerät ist der Schlüssel nicht lesbar und muss neu eingegeben werden', async () => {
  const graph = fakeGraph();
  const a = await neuerGeraeteschluessel(), b = await neuerGeraeteschluessel();
  await oeffneSpeicher(graph, { geraeteschluessel: async () => a }).schluessel.setze('sk-ant-1');
  const anderes = oeffneSpeicher(graph, { geraeteschluessel: async () => b }).schluessel;
  assert.equal(await anderes.lies(), null);
  assert.equal(await anderes.anderesGeraet(), true);
});

// Befund 1 der vierten Prüfung: jedes Gerät hat seine eigene verschlüsselte Kopie
test('zwei Geräte: nach der Eingabe auf Gerät B liest auch Gerät A den Schlüssel noch', async () => {
  const graph = fakeGraph();
  const a = await neuerGeraeteschluessel(), b = await neuerGeraeteschluessel();
  const geraetA = oeffneSpeicher(graph, { geraeteschluessel: async () => a }).schluessel;
  const geraetB = oeffneSpeicher(graph, { geraeteschluessel: async () => b }).schluessel;
  await geraetA.setze('sk-ant-1');
  assert.equal(await geraetB.anderesGeraet(), true);
  await geraetB.setze('sk-ant-1');
  assert.equal(await geraetA.lies(), 'sk-ant-1');
  assert.equal(await geraetB.lies(), 'sk-ant-1');
  assert.equal(await geraetA.anderesGeraet(), false);
  // wieder auf A eingeben sperrt B nicht aus
  await geraetA.setze('sk-ant-1');
  assert.equal(await geraetB.lies(), 'sk-ant-1');
  const roh = graph.dateien.get('linkedin-post-generator/schluessel.json');
  assert.ok(!roh.includes('sk-ant-1'));
  assert.equal(JSON.parse(roh).kopien.length, 2);
});

test('ein neuer Schlüssel auf einem Gerät verwirft die alten Kopien der anderen Geräte', async () => {
  const graph = fakeGraph();
  const a = await neuerGeraeteschluessel(), b = await neuerGeraeteschluessel();
  const geraetA = oeffneSpeicher(graph, { geraeteschluessel: async () => a }).schluessel;
  const geraetB = oeffneSpeicher(graph, { geraeteschluessel: async () => b }).schluessel;
  await geraetA.setze('sk-ant-alt');
  await geraetB.setze('sk-ant-alt');
  await geraetB.setze('sk-ant-neu');
  assert.equal(await geraetA.lies(), null);
  assert.equal(await geraetA.anderesGeraet(), true);
  assert.equal(await geraetB.lies(), 'sk-ant-neu');
});

test('eine Kopie aus der Version mit nur einem Gerät gilt weiter, auch wenn ein zweites Gerät dazukommt', async () => {
  const graph = fakeGraph();
  const a = await neuerGeraeteschluessel(), b = await neuerGeraeteschluessel();
  const { verschluessle } = await import('../src/m365/tresor.js');
  graph.dateien.set('linkedin-post-generator/schluessel.json', JSON.stringify(await verschluessle(a, 'sk-ant-1')));
  const geraetA = oeffneSpeicher(graph, { geraeteschluessel: async () => a }).schluessel;
  assert.equal(await geraetA.lies(), 'sk-ant-1');
  await oeffneSpeicher(graph, { geraeteschluessel: async () => b }).schluessel.setze('sk-ant-1');
  assert.equal(await geraetA.lies(), 'sk-ant-1');
});

test('höchstens 10 Geräte-Kopien, die älteste fällt weg', async () => {
  const graph = fakeGraph();
  const geraete = [];
  for (let i = 0; i < 11; i++) {
    const k = await neuerGeraeteschluessel();
    geraete.push(oeffneSpeicher(graph, { geraeteschluessel: async () => k }).schluessel);
    await geraete[i].setze('sk-ant-1');
  }
  assert.equal(JSON.parse(graph.dateien.get('linkedin-post-generator/schluessel.json')).kopien.length, 10);
  assert.equal(await geraete[0].lies(), null);
  assert.equal(await geraete[10].lies(), 'sk-ant-1');
});

test('loesche entfernt den Schlüssel auf allen Geräten', async () => {
  const graph = fakeGraph();
  const a = await neuerGeraeteschluessel(), b = await neuerGeraeteschluessel();
  const geraetA = oeffneSpeicher(graph, { geraeteschluessel: async () => a }).schluessel;
  const geraetB = oeffneSpeicher(graph, { geraeteschluessel: async () => b }).schluessel;
  await geraetA.setze('sk-ant-1'); await geraetB.setze('sk-ant-1');
  await geraetB.loesche();
  assert.equal(await geraetA.lies(), null);
  assert.equal(await geraetA.anderesGeraet(), false);
});

test('die Ideen-Box liegt als eigene Datei im App-Ordner', async () => {
  const g = fakeGraph();
  const { db } = oeffneSpeicher(g);
  const wert = { ideen: [{ id: 'i1', text: 'Serverraum aufgeräumt', erstellt: '2026-12-23' }] };
  await db.doc('data/users/lokal/ideen').set(wert);
  assert.deepEqual(JSON.parse(g.dateien.get('linkedin-post-generator/data~users~lokal~ideen.json')), wert);
  assert.deepEqual((await db.doc('data/users/lokal/ideen').get()).data(), wert);
  await assert.rejects(() => db.doc('data/users/lokal/ideen').set({ ideen: 'x' }));
});

// Fünfte Prüfung: Ideen einzeln, Autopilot-Lauf nur einmal pro Woche
test('Ideen liegen einzeln im Ordner ideen und kommen als Liste zurück', async () => {
  const g = fakeGraph();
  const { db } = oeffneSpeicher(g);
  const LISTE = 'data/users/lokal/lists/ideen';
  assert.deepEqual((await db.collection(LISTE).get()).docs, []);
  await db.doc(LISTE + '/i1').set({ id: 'i1', text: 'eins', erstellt: 'x' });
  await db.doc(LISTE + '/i2').set({ id: 'i2', text: 'zwei', erstellt: 'x' });
  assert.ok(g.dateien.has('linkedin-post-generator/ideen/i1.json'));
  assert.deepEqual((await db.collection(LISTE).get()).docs.map((d) => d.data().text), ['eins', 'zwei']);
  assert.deepEqual((await db.collection(ENTWUERFE).get()).docs, []);
});

test('anlegen gelingt je Woche nur einem Gerät, auch gleichzeitig', async () => {
  const g = fakeGraph();
  const pfad = 'data/users/lokal/lists/autopilot/2026-12-28';
  const wert = { woche: '2026-12-28', zeit: 'x' };
  const a = oeffneSpeicher(g).db.doc(pfad), b = oeffneSpeicher(g).db.doc(pfad);
  assert.deepEqual((await Promise.all([a.anlegen(wert), b.anlegen(wert)])).sort(), [false, true]);
  assert.equal(await a.anlegen(wert), false);
  await assert.rejects(oeffneSpeicher(fakeGraph({ status: 500 })).db.doc(pfad).anlegen(wert), { code: 'keine_verbindung' });
});
