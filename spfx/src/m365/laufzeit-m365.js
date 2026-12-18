// Ersatz für die Claude-Laufzeit (window.claude) in der SharePoint-App: Claude direkt mit dem Schlüssel der Person,
// Daten im OneDrive der Person. Gleiche Form wie server/laufzeit.js.
import { frageClaude } from '../oberflaeche/claude-auftrag.js';

const fehler = (code, message) => Object.assign(new Error(message), { code });

function uebersetze(e) {
  if (e && ['abgelehnt', 'zu_lang', 'kein_schluessel', 'keine_freigabe', 'keine_verbindung', 'ungueltig'].includes(e.code)) return e;
  const status = e && e.status;
  if (status === 401) return fehler('schluessel_ungueltig', 'Der Anthropic-API-Schlüssel ist ungültig. Hinterlege in den Einstellungen einen gültigen.');
  if (status === 429) return fehler('api_limit', 'Das Limit der Anthropic-Schnittstelle ist erreicht. Versuche es in ein paar Minuten noch einmal.');
  if (status === 402) return fehler('guthaben', 'Das Anthropic-Konto hat kein Guthaben mehr. Lade es in der Anthropic Console unter Billing auf.');
  if (e && e.name === 'APIConnectionError') return fehler('keine_verbindung', 'Die App erreicht Anthropic gerade nicht. Prüfe die Internetverbindung.');
  if (status) return fehler('api_fehler', 'Claude hat gerade einen Fehler gemeldet. Versuche es noch einmal.');
  return fehler('unterbrochen', 'Die Verbindung zu Claude wurde unterbrochen. Versuche es noch einmal.');
}

// speicher: aus oeffneSpeicher; neuerClient(apiKey): Anthropic-Client
export function baueLaufzeit({ speicher, neuerClient }) {
  let client = null; let geladen = false;
  async function holeClient() {
    if (!geladen) { const s = await speicher.schluessel.lies(); client = s ? neuerClient(s) : null; geladen = true; }
    return client;
  }
  const stand = () => ({ quelle: client ? 'app' : null, aenderbar: true });

  async function sample(prompt, { onText, webSearch, modelTier } = {}) {
    const c = await holeClient();
    if (!c) throw fehler('kein_schluessel', 'Es ist noch kein Anthropic-API-Schlüssel hinterlegt. Ohne ihn kann die App keine Posts schreiben. Trag ihn unter «Einstellungen» ein.');
    let text = '';
    try {
      return { text: await frageClaude((p, o) => c.beta.messages.stream(p, o), { prompt, webSearch, modelTier }, (delta) => { text += delta; if (onText) onText({ text }); }) };
    } catch (e) { throw uebersetze(e); }
  }
  sample.limits = async () => ({ webSearch: true });

  const einstellungen = {
    async status() { await holeClient(); return stand(); },
    // Prüft den Schlüssel zuerst mit einer kostenlosen Anfrage. Scheitert sie, bleibt der bisherige in Kraft.
    async speichern(eingabe) {
      const wert = String(eingabe || '').trim();
      if (!/^sk-ant-[\w-]{1,300}$/.test(wert)) throw fehler('ungueltig', 'Das sieht nicht nach einem Anthropic-API-Schlüssel aus. Er beginnt mit «sk-ant-».');
      const neu = neuerClient(wert);
      try { await neu.models.list({ limit: 1 }); } catch (e) { throw uebersetze(e); }
      await speicher.schluessel.setze(wert);
      client = neu; geladen = true;
      return stand();
    },
    async entfernen() { await speicher.schluessel.loesche(); client = null; geladen = true; return stand(); },
  };

  // Daten liegen ohnehin im OneDrive der Person, darum genügt ein fester Benutzer wie beim Server
  const user = { id: async () => 'lokal' };
  const downloads = {
    async save({ filename, data }) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(data); a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    },
  };
  const angebot = { sample, db: speicher.db, user, downloads };
  return { ort: 'onedrive', einstellungen, use: async (name) => angebot[name] || null };
}
