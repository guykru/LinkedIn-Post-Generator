import test from 'node:test';
import assert from 'node:assert/strict';
import { frageClaude, MODEL } from '../claude-auftrag.js';

// Ersatz für client.beta.messages.stream: gibt vorbereitete Antworten zurück und merkt sich die Anfragen
function fakeStream(antworten) {
  const anfragen = [];
  const stream = (params) => {
    anfragen.push(structuredClone(params));
    const a = antworten.shift();
    let onText = () => {};
    return {
      on(name, fn) { if (name === 'text') onText = fn; return this; },
      async finalMessage() { if (a instanceof Error) throw a; for (const b of a.content) if (b.type === 'text') onText(b.text); return a; },
    };
  };
  return { stream, anfragen };
}
const text = (t, stop_reason = 'end_turn', extra = {}) => ({ stop_reason, content: [{ type: 'text', text: t }], ...extra });

test('liefert nur den Text nach dem letzten Werkzeugschritt', async () => {
  const { stream } = fakeStream([{ stop_reason: 'end_turn', content: [
    { type: 'text', text: 'Ich suche kurz.' }, { type: 'server_tool_use' }, { type: 'web_search_tool_result' }, { type: 'text', text: 'Ergebnis' },
  ] }]);
  assert.equal(await frageClaude(stream, { prompt: 'x' }, () => {}), 'Ergebnis');
});

test('setzt nach pause_turn mit Container fort', async () => {
  const { stream, anfragen } = fakeStream([text('Teil 1 ', 'pause_turn', { container: { id: 'c1' } }), text('Teil 2')]);
  const deltas = [];
  assert.equal(await frageClaude(stream, { prompt: 'x' }, (d) => deltas.push(d)), 'Teil 1 Teil 2');
  assert.equal(anfragen[1].container, 'c1');
  assert.equal(anfragen[1].messages.at(-1).role, 'assistant');
  assert.deepEqual(deltas, ['Teil 1 ', 'Teil 2']);
});

test('gibt nach 5 Fortsetzungen zu_lang', async () => {
  const { stream } = fakeStream(Array.from({ length: 6 }, () => text('…', 'pause_turn')));
  await assert.rejects(frageClaude(stream, { prompt: 'x' }, () => {}), { code: 'zu_lang' });
});

test('refusal ergibt abgelehnt, max_tokens ergibt zu_lang', async () => {
  await assert.rejects(frageClaude(fakeStream([text('', 'refusal')]).stream, { prompt: 'x' }, () => {}), { code: 'abgelehnt' });
  await assert.rejects(frageClaude(fakeStream([text('', 'max_tokens')]).stream, { prompt: 'x' }, () => {}), { code: 'zu_lang' });
});

test('webSearch setzt das Werkzeug web_search_20260318 mit max_uses 8', async () => {
  const { stream, anfragen } = fakeStream([text('a'), text('b')]);
  await frageClaude(stream, { prompt: 'x', webSearch: true }, () => {});
  assert.deepEqual(anfragen[0].tools, [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }]);
  await frageClaude(stream, { prompt: 'x' }, () => {});
  assert.equal(anfragen[1].tools, undefined);
});

test('modelTier complex ergibt effort high, unbekannt medium, Modell Fable 5.2', async () => {
  const { stream, anfragen } = fakeStream([text('a'), text('b')]);
  await frageClaude(stream, { prompt: 'x', modelTier: 'complex' }, () => {});
  await frageClaude(stream, { prompt: 'x', modelTier: 'gibtsnicht' }, () => {});
  assert.equal(anfragen[0].output_config.effort, 'high');
  assert.equal(anfragen[1].output_config.effort, 'medium');
  assert.equal(anfragen[0].model, MODEL);
  assert.equal(MODEL, 'claude-fable-5-2');
  assert.equal(anfragen[0].max_tokens, 32000);
});

test('ein anderes Modell geht mit, Haiku ohne Ausweichmodell', async () => {
  const { stream, anfragen } = fakeStream([text('a'), text('b')]);
  await frageClaude(stream, { prompt: 'x' }, () => {}, undefined, { modell: 'claude-opus-5-5' });
  await frageClaude(stream, { prompt: 'x' }, () => {}, undefined, { modell: 'claude-haiku-5-5' });
  assert.equal(anfragen[0].model, 'claude-opus-5-5');
  assert.equal(anfragen[0].fallbacks, 'default');
  assert.equal(anfragen[1].model, 'claude-haiku-5-5');
  assert.ok(!('fallbacks' in anfragen[1]) && !('betas' in anfragen[1]));
});

test('zählt die Tokens über alle Fortsetzungen', async () => {
  const { stream } = fakeStream([
    text('a', 'pause_turn', { usage: { input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 20 } }),
    text('b', 'end_turn', { usage: { input_tokens: 200, cache_creation_input_tokens: 10, output_tokens: 30 } }),
  ]);
  const verbrauch = { eingabe: 0, ausgabe: 0 };
  await frageClaude(stream, { prompt: 'x' }, () => {}, undefined, { verbrauch });
  assert.deepEqual(verbrauch, { eingabe: 360, ausgabe: 50 });
});

// Wie die echte Schnittstelle: Beim Start meldet sie die Eingabe, die Ausgabe-Tokens aber erst am Ende der Antwort.
function abbrechend(gemeldet, geschrieben) {
  return () => {
    let onText = () => {};
    return {
      on(name, fn) { if (name === 'text') onText = fn; return this; },
      get currentMessage() { return gemeldet ? { usage: gemeldet } : undefined; },
      async finalMessage() { onText(geschrieben); throw Object.assign(new Error('abgebrochen'), { name: 'APIUserAbortError' }); },
    };
  };
}

test('bei einem Abbruch zählt die bereits geschriebene Antwort, auch wenn die Schnittstelle fast keine Ausgabe meldet', async () => {
  const verbrauch = { eingabe: 0, ausgabe: 0 };
  await assert.rejects(frageClaude(abbrechend({ input_tokens: 1000, output_tokens: 1 }, 'x'.repeat(2000)), { prompt: 'x' }, () => {}, undefined, { verbrauch }));
  assert.equal(verbrauch.eingabe, 1000);
  assert.equal(verbrauch.ausgabe, 500);
});

test('bei einem Abbruch zählt die gemeldete Ausgabe, wenn sie grösser ist als die Schätzung', async () => {
  const verbrauch = { eingabe: 0, ausgabe: 0 };
  await assert.rejects(frageClaude(abbrechend({ input_tokens: 1000, output_tokens: 900 }, 'kurz'), { prompt: 'x' }, () => {}, undefined, { verbrauch }));
  assert.deepEqual(verbrauch, { eingabe: 1000, ausgabe: 900 });
});

test('fehlt jede Meldung, wird ein Abbruch aus Auftrag und Antwort geschätzt', async () => {
  const verbrauch = { eingabe: 0, ausgabe: 0 };
  await assert.rejects(frageClaude(abbrechend(null, 'y'.repeat(400)), { prompt: 'Hallo '.repeat(200) }, () => {}, undefined, { verbrauch }));
  assert.ok(verbrauch.eingabe >= 300);
  assert.equal(verbrauch.ausgabe, 100);
});

test('mit Websuche sammelt quellen die Adressen der Suchtreffer über alle Fortsetzungen', async () => {
  const { stream } = fakeStream([
    { stop_reason: 'pause_turn', content: [{ type: 'server_tool_use' }, { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://a.ch/1' }] }] },
    { stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://b.ch/2' }] }, { type: 'text', text: '{}' }] },
  ]);
  const quellen = [];
  await frageClaude(stream, { prompt: 'x', webSearch: true }, () => {}, undefined, { quellen });
  assert.deepEqual(quellen, ['https://a.ch/1', 'https://b.ch/2']);
});
