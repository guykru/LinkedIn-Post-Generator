// Kleiner Server für den Betrieb ausserhalb von Claude: liefert die Seite aus und reicht KI-Aufrufe an Anthropic weiter.
// Der API-Schlüssel bleibt hier und gelangt nie in den Browser.
import http from 'node:http';
import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import Anthropic from '@anthropic-ai/sdk';
import { ENTWUERFE, pruefungFuer } from './daten.js';

const MODEL = 'claude-fable-5-2';
const MAX_BODY = 100_000;
const MAX_FORTSETZUNGEN = 5;
const EFFORT = { quick: 'low', default: 'medium', complex: 'high' };
const JS = 'text/javascript; charset=utf-8';
const SEITE = new URL('../prototype/', import.meta.url);
const DATEIEN = {
  '/': [new URL('index.html', SEITE), 'text/html; charset=utf-8'],
  '/app.js': [new URL('app.js', SEITE), JS],
  '/logic.js': [new URL('logic.js', SEITE), JS],
  '/style.css': [new URL('style.css', SEITE), 'text/css; charset=utf-8'],
  '/laufzeit.js': [new URL('laufzeit.js', import.meta.url), JS],
};
const KOPF = {
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-cache',
};
// Nur Microsoft Teams (Desktop, Web, Handy) darf die Startseite einbetten, wenn TEAMS=1 gesetzt ist
const TEAMS_RAHMEN = "frame-ancestors 'self' https://teams.microsoft.com https://*.teams.microsoft.com https://*.cloud.microsoft https://*.office.com https://*.microsoft365.com";

class Meldung extends Error {
  constructor(code, message, status = 502) { super(message); this.code = code; this.status = status; }
}

function uebersetze(e) {
  if (e instanceof Meldung) return e;
  if (e instanceof Anthropic.AuthenticationError) return new Meldung('schluessel_ungueltig', 'Der Anthropic-API-Schlüssel ist ungültig. Hinterlege in den Einstellungen einen gültigen.', 400);
  if (e instanceof Anthropic.RateLimitError) return new Meldung('api_limit', 'Das Limit der Anthropic-Schnittstelle ist erreicht. Versuche es in ein paar Minuten noch einmal.');
  if (e instanceof Anthropic.APIError && e.status === 402) return new Meldung('guthaben', 'Das Anthropic-Konto hat kein Guthaben mehr. Lade es in der Anthropic Console unter Billing auf.');
  if (e instanceof Anthropic.APIConnectionError) return new Meldung('keine_verbindung', 'Der Server erreicht Anthropic gerade nicht. Prüfe die Internetverbindung.');
  return new Meldung('api_fehler', 'Claude hat gerade einen Fehler gemeldet. Versuche es noch einmal.');
}

// Nur der Text nach dem letzten Werkzeugschritt zählt, davor stehen höchstens Zwischenbemerkungen.
function antwortText(content) {
  const letzter = content.findLastIndex((b) => b.type === 'server_tool_use' || b.type.endsWith('_tool_result'));
  return content.slice(letzter + 1).filter((b) => b.type === 'text').map((b) => b.text).join('');
}

async function frageClaude(client, { prompt, webSearch, modelTier }, onDelta, signal) {
  const params = {
    model: MODEL, max_tokens: 32000,
    output_config: { effort: EFFORT[modelTier] || 'medium' },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    messages: [{ role: 'user', content: prompt }],
  };
  if (webSearch) params.tools = [{ type: 'web_search_20260318', name: 'web_search', max_uses: 8 }];
  const alles = [];
  for (let i = 0; i <= MAX_FORTSETZUNGEN; i++) {
    const stream = client.beta.messages.stream(params, { signal });
    stream.on('text', onDelta);
    const antwort = await stream.finalMessage();
    alles.push(...antwort.content);
    if (antwort.stop_reason === 'pause_turn') {
      params.messages = [...params.messages, { role: 'assistant', content: antwort.content }];
      if (antwort.container) params.container = antwort.container.id;
      continue;
    }
    if (antwort.stop_reason === 'refusal') throw new Meldung('abgelehnt', 'Claude möchte dazu nichts schreiben. Formuliere die Stichworte anders.');
    if (antwort.stop_reason === 'max_tokens') throw new Meldung('zu_lang', 'Die Antwort wurde zu lang und ist unvollständig. Versuche es noch einmal.');
    return antwortText(alles);
  }
  throw new Meldung('zu_lang', 'Die Suche hat zu lange gedauert. Versuche es noch einmal.');
}

async function lies(req) {
  let body = '';
  req.setEncoding('utf8');
  // Auch bei zu grossen Anfragen fertig lesen, damit die Antwort ankommt, aber nichts mehr behalten
  let zuGross = false;
  for await (const teil of req) { if (body.length + teil.length > MAX_BODY) { zuGross = true; body = ''; } else if (!zuGross) body += teil; }
  if (zuGross) throw new Meldung('zu_gross', 'Die Anfrage ist zu gross.', 413);
  try { return JSON.parse(body); } catch { throw new Meldung('ungueltig', 'Die Anfrage war nicht lesbar.', 400); }
}

// Liefert zwei Server mit derselben App: «oeffentlich» fürs Netz und «verwaltung» nur für den Rechner selbst.
// Nur über «verwaltung» lässt sich der Schlüssel ändern, weil die App keine Anmeldung hat und http nicht verschlüsselt.
export function createApp({ client = null, ki = { client, quelle: null }, aktualisierung = null, daten = null, hosts = [], teams = false, maxProStunde = 60, log = console.error } = {}) {
  const erlaubt = new Set(['localhost', ...hosts]);
  let aufrufe = [];

  function pruefeHost(req, lokal) {
    let name;
    try { name = new URL('http://' + req.headers.host).hostname.replace(/^\[|\]$/g, ''); } catch { name = ''; }
    // Fremde Namen abweisen, damit keine andere Website diesen Server über einen eigenen Namen ansprechen kann
    if (lokal ? name !== 'localhost' && name !== '127.0.0.1' : !isIP(name) && !erlaubt.has(name)) throw new Meldung('host', 'Dieser Name ist nicht freigegeben.', 403);
  }
  function pruefeLimit() {
    const jetzt = Date.now();
    aufrufe = aufrufe.filter((t) => jetzt - t < 3_600_000);
    if (aufrufe.length >= maxProStunde) throw new Meldung('stundenlimit', 'Das Stundenlimit dieser Installation ist erreicht. Versuche es später noch einmal.', 429);
    aufrufe.push(jetzt);
  }
  function pruefeHerkunft(req) {
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host && req.headers.origin !== 'https://' + req.headers.host) throw new Meldung('herkunft', 'Anfragen von anderen Seiten sind nicht erlaubt.', 403);
  }
  async function liesJson(req) {
    pruefeHerkunft(req);
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Meldung('format', 'Nur JSON ist erlaubt.', 415);
    return lies(req);
  }
  async function sample(req, res) {
    const body = await liesJson(req);
    if (typeof body?.prompt !== 'string' || !body.prompt.trim()) throw new Meldung('ungueltig', 'Der Auftrag an Claude fehlt.', 400);
    const aktuell = ki.client;
    if (!aktuell) throw new Meldung('kein_schluessel', 'Auf dem Server ist noch kein Anthropic-API-Schlüssel hinterlegt. Ohne ihn kann die App keine Posts schreiben. Trag ihn unter «Einstellungen» ein.', 503);
    pruefeLimit();
    const abbruch = new AbortController();
    res.on('close', () => abbruch.abort());
    const sende = (o) => res.write(JSON.stringify(o) + '\n');
    res.writeHead(200, { ...KOPF, 'content-type': 'application/x-ndjson; charset=utf-8' });
    res.flushHeaders();
    try {
      sende({ text: await frageClaude(aktuell, body, (delta) => sende({ delta }), abbruch.signal) });
    } catch (e) {
      if (abbruch.signal.aborted) return;
      const m = uebersetze(e);
      log(`KI-Aufruf fehlgeschlagen: ${m.code}, Status ${e.status ?? '-'}, ${e.name}, Anfrage ${e.requestID ?? '-'}`);
      sende({ error: { code: m.code, message: m.message } });
    }
    res.end();
  }
  async function schluessel(req, res, lokal) {
    if (req.method !== 'GET') {
      if (!lokal) throw new Meldung('nur_lokal', 'Der Schlüssel lässt sich nur direkt auf dem Rechner ändern, auf dem die App läuft.', 403);
      if (req.method === 'PUT') {
        const wert = (await liesJson(req))?.schluessel;
        if (typeof wert !== 'string' || !/^sk-ant-[\w-]{1,300}$/.test(wert.trim())) throw new Meldung('ungueltig', 'Das sieht nicht nach einem Anthropic-API-Schlüssel aus. Er beginnt mit «sk-ant-».', 400);
        try { await ki.speichern(wert); } catch (e) { if (e instanceof Anthropic.APIError) throw uebersetze(e); throw e; }
      } else if (req.method === 'DELETE') {
        pruefeHerkunft(req);
        await ki.entfernen();
      } else throw new Meldung('methode', 'Nicht erlaubt.', 405);
    }
    res.writeHead(200, { ...KOPF, 'content-type': 'application/json' });
    res.end(JSON.stringify({ quelle: ki.quelle, aenderbar: lokal }));
  }
  async function update(req, res, lokal) {
    if (!aktualisierung) throw new Meldung('nicht_gefunden', 'Nicht gefunden.', 404);
    let stand;
    if (req.method === 'POST') {
      if (!lokal) throw new Meldung('nur_lokal', 'Ein Update lässt sich nur direkt auf dem Rechner starten, auf dem die App läuft.', 403);
      pruefeHerkunft(req);
      stand = await aktualisierung.anfordern();
    } else if (req.method === 'GET') stand = await aktualisierung.status();
    else throw new Meldung('methode', 'Nicht erlaubt.', 405);
    res.writeHead(200, { ...KOPF, 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ...stand, aenderbar: lokal }));
  }
  async function gespeichertes(req, res, pfad) {
    const passt = daten && pruefungFuer(pfad);
    if (!passt && !(daten && pfad === ENTWUERFE)) throw new Meldung('nicht_gefunden', 'Nicht gefunden.', 404);
    let antwort = { ok: true };
    if (req.method === 'GET') antwort = passt ? { wert: daten.lies(pfad) } : { werte: daten.entwuerfe() };
    else if (req.method === 'PUT' && passt) {
      const wert = await liesJson(req);
      if (!passt(wert)) throw new Meldung('ungueltig', 'Diese Daten lassen sich nicht speichern.', 400);
      daten.setze(pfad, wert);
    } else if (req.method === 'DELETE' && passt) {
      pruefeHerkunft(req);
      daten.loesche(pfad);
    } else throw new Meldung('methode', 'Nicht erlaubt.', 405);
    res.writeHead(200, { ...KOPF, 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(antwort));
  }
  async function behandle(req, res, lokal) {
    pruefeHost(req, lokal);
    const pfad = req.url.split('?')[0];
    if (pfad === '/api/sample' && req.method === 'POST') return sample(req, res);
    if (pfad === '/api/schluessel') return schluessel(req, res, lokal);
    if (pfad === '/api/aktualisierung') return update(req, res, lokal);
    if (pfad.startsWith('/api/daten/')) return gespeichertes(req, res, pfad.slice('/api/daten/'.length));
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Meldung('methode', 'Nicht erlaubt.', 405);
    if (pfad === '/api/health') {
      res.writeHead(200, { ...KOPF, 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, ki: !!ki.client }));
    }
    if (!Object.hasOwn(DATEIEN, pfad)) throw new Meldung('nicht_gefunden', 'Nicht gefunden.', 404);
    const [datei, typ] = DATEIEN[pfad];
    let inhalt = await readFile(datei);
    if (pfad === '/') inhalt = String(inhalt).replace('<script type="module"', '<script src="laufzeit.js"></script>\n<script type="module"');
    const kopf = { ...KOPF, 'content-type': typ };
    if (pfad === '/' && teams && !lokal) kopf['content-security-policy'] = KOPF['content-security-policy'].replace("frame-ancestors 'none'", TEAMS_RAHMEN);
    res.writeHead(200, kopf);
    res.end(inhalt);
  }

  const server = (lokal) => http.createServer((req, res) => {
    behandle(req, res, lokal).catch((e) => {
      if (!(e instanceof Meldung)) log(e);
      const m = e instanceof Meldung ? e : new Meldung('fehler', 'Interner Fehler.', 500);
      if (res.headersSent) return res.destroy();
      res.writeHead(m.status, { ...KOPF, 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: { code: m.code, message: m.message } }) + '\n');
    });
  });
  return { oeffentlich: server(false), verwaltung: server(true) };
}
