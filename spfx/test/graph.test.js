import test from 'node:test';
import assert from 'node:assert/strict';
import { baueGraph } from '../src/m365/graph.js';

// Ersatz für MSGraphClientV3: merkt sich die Aufrufe der Kette api(url).responseType().header().get/put/delete
function fakeClient(antworten) {
  const aufrufe = [];
  const client = {
    api(url) {
      const a = { url, responseType: null, header: {} };
      aufrufe.push(a);
      const kette = {
        responseType(t) { a.responseType = t; return kette; },
        header(k, v) { a.header[k] = v; return kette; },
        async get() { a.methode = 'get'; return antworten[url]; },
        async put(body) { a.methode = 'put'; a.body = body; return {}; },
        async delete() { a.methode = 'delete'; },
      };
      return kette;
    },
  };
  return { client, aufrufe };
}

test('Dateiinhalt wird als Text geholt und als JSON gelesen, auch bei octet-stream', async () => {
  const { client, aufrufe } = fakeClient({ '/x:/content': '{"a":1}' });
  assert.deepEqual(await baueGraph(client).get('/x:/content'), { a: 1 });
  assert.equal(aufrufe[0].responseType, 'text');
});

test('Listen (children) kommen als JSON ohne Text-Umweg', async () => {
  const { client, aufrufe } = fakeClient({ '/o:/children': { value: [{ name: 'a.json' }] } });
  assert.deepEqual(await baueGraph(client).get('/o:/children'), { value: [{ name: 'a.json' }] });
  assert.equal(aufrufe[0].responseType, null);
});

test('put schickt JSON-Text mit Content-Type, delete ruft delete', async () => {
  const { client, aufrufe } = fakeClient({});
  const g = baueGraph(client);
  await g.put('/x:/content', '{"a":1}');
  await g.delete('/x:/content');
  assert.equal(aufrufe[0].methode, 'put');
  assert.equal(aufrufe[0].body, '{"a":1}');
  assert.equal(aufrufe[0].header['Content-Type'], 'application/json');
  assert.equal(aufrufe[1].methode, 'delete');
});
