import test from 'node:test';
import assert from 'node:assert/strict';
import { oeffneSpeicher } from '../src/m365/speicher.js';

// Ersatz für Microsoft Graph: Dateien im App-Ordner als Map
function fakeGraph({ status = null } = {}) {
  const dateien = new Map();
  const fehler = (statusCode) => Object.assign(new Error('Graph ' + statusCode), { statusCode });
  const name = (url) => decodeURIComponent(url.match(/approot:\/(.+?):\//)[1]);
  return {
    dateien,
    async get(url) {
      if (status) throw fehler(status);
      if (url.endsWith(':/children')) {
        const ordner = name(url) + '/';
        const kinder = [...dateien.keys()].filter((k) => k.startsWith(ordner) && !k.slice(ordner.length).includes('/'));
        if (!kinder.length) throw fehler(404);
        return { value: kinder.map((k) => ({ name: k.slice(ordner.length) })) };
      }
      if (!dateien.has(name(url))) throw fehler(404);
      return JSON.parse(dateien.get(name(url)));
    },
    async put(url, body) { if (status) throw fehler(status); dateien.set(name(url), body); },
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
