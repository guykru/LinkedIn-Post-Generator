// Ersatz für die Claude-Laufzeit (window.claude) in der SharePoint-App: Claude direkt mit dem Schlüssel der Person,
// Daten im OneDrive der Person. Gleiche Form wie server/laufzeit.js.
import { frageClaude } from '../oberflaeche/claude-auftrag.js';
import { kiVorgaben, kiWertGueltig, modellListe, monatVon, monatsstand } from '../oberflaeche/kosten.js';

const fehler = (code, message) => Object.assign(new Error(message), { code });

function uebersetze(e) {
  if (e && ['abgelehnt', 'zu_lang', 'kein_schluessel', 'keine_freigabe', 'keine_verbindung', 'ungueltig', 'monatslimit'].includes(e.code)) return e;
  const status = e && e.status;
  if (status === 401) return fehler('schluessel_ungueltig', 'Der Anthropic-API-Schlüssel ist ungültig. Hinterlege in den Einstellungen einen gültigen.');
  if (status === 429) return fehler('api_limit', 'Das Limit der Anthropic-Schnittstelle ist erreicht. Versuche es in ein paar Minuten noch einmal.');
  if (status === 402) return fehler('guthaben', 'Das Anthropic-Konto hat kein Guthaben mehr. Lade es in der Anthropic Console unter Billing auf.');
  if (e && e.name === 'APIConnectionError') return fehler('keine_verbindung', 'Die App erreicht Anthropic gerade nicht. Prüfe die Internetverbindung.');
  if (status) return fehler('api_fehler', 'Claude hat gerade einen Fehler gemeldet. Versuche es noch einmal.');
  return fehler('unterbrochen', 'Die Verbindung zu Claude wurde unterbrochen. Versuche es noch einmal.');
}

// Monate, die im Verbrauch bleiben. Ältere fallen beim nächsten Buchen weg.
const MONATE = 13;
const zeilenVon = (monat) => Object.entries(monat || {}).map(([modell, z]) => ({ modell, aufrufe: z.aufrufe || 0, eingabe: z.eingabe || 0, ausgabe: z.ausgabe || 0 }));

// speicher: aus oeffneSpeicher; neuerClient(apiKey): Anthropic-Client
// Wie in der Docker-Version gibt es eine Kostenbremse: Jeder Aufruf wird mit Modell und Tokens im OneDrive gezählt,
// und ist das Monatslimit erreicht, ruft die App Claude nicht mehr auf.
export function baueLaufzeit({ speicher, neuerClient, jetzt = () => new Date() }) {
  let warteschlange = Promise.resolve();
  // Nacheinander buchen, damit sich zwei Aufrufe nicht gegenseitig überschreiben
  function buche(modell, v) {
    warteschlange = warteschlange.then(async () => {
      const alle = (await speicher.verbrauch.lies()) || {};
      const monat = monatVon(jetzt());
      const z = ((alle[monat] = alle[monat] || {})[modell] = alle[monat][modell] || { aufrufe: 0, eingabe: 0, ausgabe: 0 });
      z.aufrufe += 1; z.eingabe += v.eingabe; z.ausgabe += v.ausgabe;
      const behalten = Object.keys(alle).sort().slice(-MONATE);
      await speicher.verbrauch.setze(Object.fromEntries(behalten.map((m) => [m, alle[m]])));
    }).catch(() => {});
    return warteschlange;
  }
  async function stand() {
    await warteschlange;
    const [ki, alle] = await Promise.all([speicher.ki.lies(), speicher.verbrauch.lies()]);
    const monat = monatVon(jetzt());
    return { monat, ...monatsstand(zeilenVon((alle || {})[monat])), ...kiVorgaben(ki), aenderbar: true, modelle: modellListe() };
  }

  let client = null; let geladen = false; let anderesGeraet = false;
  async function holeClient() {
    if (!geladen) {
      const s = await speicher.schluessel.lies();
      client = s ? neuerClient(s) : null;
      anderesGeraet = !s && !!speicher.schluessel.anderesGeraet && await speicher.schluessel.anderesGeraet();
      geladen = true;
    }
    return client;
  }
  const schluesselStand = () => ({ quelle: client ? 'app' : null, aenderbar: true, ...(anderesGeraet && !client ? { anderesGeraet: true } : {}) });

  async function sample(prompt, { onText, webSearch, modelTier } = {}) {
    const c = await holeClient();
    if (!c && anderesGeraet) throw fehler('kein_schluessel', 'Dein Anthropic-Schlüssel ist verschlüsselt und auf diesem Gerät noch nicht freigeschaltet. Gib ihn unter «Einstellungen» hier einmal neu ein.');
    if (!c) throw fehler('kein_schluessel', 'Es ist noch kein Anthropic-API-Schlüssel hinterlegt. Ohne ihn kann die App keine Posts schreiben. Trag ihn unter «Einstellungen» ein.');
    const s = await stand();
    if (s.monatslimit > 0 && s.kosten >= s.monatslimit) throw fehler('monatslimit', `Dein Monatslimit von ${s.monatslimit.toFixed(2)} US-Dollar ist erreicht. Du kannst es unter «Einstellungen» ändern.`);
    let text = '';
    const verbrauch = { eingabe: 0, ausgabe: 0 };
    try {
      const quellen = [];
      const antwort = await frageClaude((p, o) => c.beta.messages.stream(p, o), { prompt, webSearch, modelTier }, (delta) => { text += delta; if (onText) onText({ text }); }, undefined, { modell: s.modell, verbrauch, quellen });
      return webSearch ? { text: antwort, quellen } : { text: antwort };
    } catch (e) { throw uebersetze(e); }
    finally { if (verbrauch.eingabe || verbrauch.ausgabe) await buche(s.modell, verbrauch); }
  }
  sample.limits = async () => ({ webSearch: true });

  const einstellungen = {
    async status() { await holeClient(); return schluesselStand(); },
    // Prüft den Schlüssel zuerst mit einer kostenlosen Anfrage. Scheitert sie, bleibt der bisherige in Kraft.
    async speichern(eingabe) {
      const wert = String(eingabe || '').trim();
      if (!/^sk-ant-[\w-]{1,300}$/.test(wert)) throw fehler('ungueltig', 'Das sieht nicht nach einem Anthropic-API-Schlüssel aus. Er beginnt mit «sk-ant-».');
      const neu = neuerClient(wert);
      try { await neu.models.list({ limit: 1 }); } catch (e) { throw uebersetze(e); }
      await speicher.schluessel.setze(wert);
      client = neu; geladen = true;
      return schluesselStand();
    },
    verbrauch: stand,
    async setzeKi(wert) {
      const gueltig = kiWertGueltig(wert);
      if (!gueltig) throw fehler('ungueltig', 'Wähle ein Modell aus der Liste und ein Monatslimit zwischen 0 und 100000 US-Dollar. 0 heisst: kein Limit.');
      await speicher.ki.setze(gueltig);
      return stand();
    },
    async entfernen() { await speicher.schluessel.loesche(); client = null; geladen = true; anderesGeraet = false; return schluesselStand(); },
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
