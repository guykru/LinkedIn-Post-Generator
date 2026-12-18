// Ein Auftrag an Claude mit Fortsetzungen und Websuche. Gemeinsam für den Server (Docker) und die SharePoint-App.
export const MODEL = 'claude-fable-5-2';
const MAX_FORTSETZUNGEN = 5;
const EFFORT = { quick: 'low', default: 'medium', complex: 'high' };

const fehler = (code, message) => Object.assign(new Error(message), { code });

// Nur der Text nach dem letzten Werkzeugschritt zählt, davor stehen höchstens Zwischenbemerkungen.
function antwortText(content) {
  const letzter = content.findLastIndex((b) => b.type === 'server_tool_use' || b.type.endsWith('_tool_result'));
  return content.slice(letzter + 1).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// stream(params, { signal }) hat die Form von client.beta.messages.stream
export async function frageClaude(stream, { prompt, webSearch, modelTier }, onDelta, signal) {
  const params = {
    model: MODEL, max_tokens: 32000,
    output_config: { effort: EFFORT[modelTier] || 'medium' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  };
  if (webSearch) params.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }];
  const alles = [];
  for (let i = 0; i <= MAX_FORTSETZUNGEN; i++) {
    const s = stream(params, { signal });
    s.on('text', onDelta);
    const antwort = await s.finalMessage();
    alles.push(...antwort.content);
    if (antwort.stop_reason === 'pause_turn') {
      params.messages = [...params.messages, { role: 'assistant', content: antwort.content }];
      if (antwort.container) params.container = antwort.container.id;
      continue;
    }
    if (antwort.stop_reason === 'refusal') throw fehler('abgelehnt', 'Claude möchte dazu nichts schreiben. Formuliere die Stichworte anders.');
    if (antwort.stop_reason === 'max_tokens') throw fehler('zu_lang', 'Die Antwort wurde zu lang und ist unvollständig. Versuche es noch einmal.');
    return antwortText(alles);
  }
  throw fehler('zu_lang', 'Die Suche hat zu lange gedauert. Versuche es noch einmal.');
}
