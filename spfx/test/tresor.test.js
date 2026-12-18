import test from 'node:test';
import assert from 'node:assert/strict';
import { verschluessle, entschluessle, neuerGeraeteschluessel } from '../src/m365/tresor.js';

test('verschlüsselt mit AES-GCM: der Text steht nicht in der Datei, mit demselben Geräteschlüssel kommt er zurück', async () => {
  const k = await neuerGeraeteschluessel();
  const datei = await verschluessle(k, 'sk-ant-geheim-123');
  assert.equal(datei.v, 1);
  assert.ok(!JSON.stringify(datei).includes('geheim'));
  assert.equal(await entschluessle(k, datei), 'sk-ant-geheim-123');
  // jedes Mal ein neuer Zufallswert
  assert.notEqual((await verschluessle(k, 'x')).iv, (await verschluessle(k, 'x')).iv);
});

test('mit einem anderen Geräteschlüssel oder veränderter Datei kommt null zurück', async () => {
  const datei = await verschluessle(await neuerGeraeteschluessel(), 'sk-ant-1');
  assert.equal(await entschluessle(await neuerGeraeteschluessel(), datei), null);
  const k = await neuerGeraeteschluessel();
  const echt = await verschluessle(k, 'sk-ant-1');
  assert.equal(await entschluessle(k, { ...echt, daten: echt.daten.slice(0, -4) + 'AAAA' }), null);
  assert.equal(await entschluessle(k, { v: 1 }), null);
});

test('der Geräteschlüssel lässt sich nicht auslesen', async () => {
  const k = await neuerGeraeteschluessel();
  assert.equal(k.extractable, false);
});
