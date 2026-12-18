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
