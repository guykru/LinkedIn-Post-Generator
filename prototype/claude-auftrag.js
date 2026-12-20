// Ein Auftrag an Claude mit Fortsetzungen und Websuche. Gemeinsam für den Server (Docker) und die SharePoint-App.
import { MODELLE, STANDARD_MODELL } from './kosten.js';
import { quellenAusAntwort } from './logic.js';

export const MODEL = STANDARD_MODELL;
const MAX_FORTSETZUNGEN = 5;
const EFFORT = { quick: 'low', default: 'medium', complex: 'high' };

const fehler = (code, message) => Object.assign(new Error(message), { code });

// Nur der Text nach dem letzten Werkzeugschritt zählt, davor stehen höchstens Zwischenbemerkungen.
function antwortText(content) {
  const letzter = content.findLastIndex((b) => b.type === 'server_tool_use' || b.type.endsWith('_tool_result'));
  return content.slice(letzter + 1).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

const eingabeVon = (u) => (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);

// stream(params, { signal }) hat die Form von client.beta.messages.stream.
// verbrauch ({ eingabe, ausgabe }) wird mit den Tokens gefüllt, auch bei einem Fehler oder Abbruch mittendrin.
// quellen bekommt die Adressen, die die Websuche geliefert hat (zum Prüfen der Quellen-Links).
export async function frageClaude(stream, { prompt, webSearch, modelTier }, onDelta, signal, { modell = MODEL, verbrauch = { eingabe: 0, ausgabe: 0 }, quellen = [] } = {}) {
  const params = {
    model: modell, max_tokens: 32000,
    output_config: { effort: EFFORT[modelTier] || 'medium' },
    messages: [{ role: 'user', content: prompt }],
  };
  if (!MODELLE[modell] || MODELLE[modell].ausweich) Object.assign(params, { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  if (webSearch) params.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }];
  const alles = [];
  for (let i = 0; i <= MAX_FORTSETZUNGEN; i++) {
    const s = stream(params, { signal });
    let geschrieben = 0;
    s.on('text', (t) => { geschrieben += t.length; onDelta(t); });
    let antwort;
    try {
      antwort = await s.finalMessage();
    } catch (e) {
      // Auch ein abgebrochener Aufruf kostet. Die Schnittstelle meldet die Ausgabe-Tokens erst am Ende einer Antwort,
      // darum zählt bei der Ausgabe das Grössere: gemeldeter Stand oder Schätzung aus dem bereits Geschriebenen
      // (rund 4 Zeichen je Token). Das Nachdenken wird nicht gestreamt, es bleibt also eine Untergrenze.
      const u = (s.currentMessage && s.currentMessage.usage) || {};
      verbrauch.eingabe += eingabeVon(u) || Math.ceil(JSON.stringify(params.messages).length / 4);
      verbrauch.ausgabe += Math.max(u.output_tokens || 0, Math.ceil(geschrieben / 4));
      throw e;
    }
    const u = antwort.usage || {};
    verbrauch.eingabe += eingabeVon(u);
    verbrauch.ausgabe += u.output_tokens || 0;
    alles.push(...antwort.content);
    if (antwort.stop_reason === 'pause_turn') {
      params.messages = [...params.messages, { role: 'assistant', content: antwort.content }];
      if (antwort.container) params.container = antwort.container.id;
      continue;
    }
    if (antwort.stop_reason === 'refusal') throw fehler('abgelehnt', 'Claude möchte dazu nichts schreiben. Formuliere die Stichworte anders.');
    if (antwort.stop_reason === 'max_tokens') throw fehler('zu_lang', 'Die Antwort wurde zu lang und ist unvollständig. Versuche es noch einmal.');
    quellen.push(...quellenAusAntwort(alles));
    return antwortText(alles);
  }
  throw fehler('zu_lang', 'Die Suche hat zu lange gedauert. Versuche es noch einmal.');
}
