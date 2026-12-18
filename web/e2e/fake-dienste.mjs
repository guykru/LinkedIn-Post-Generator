// Gefälschtes Supabase (Anmeldung und Tabellen im Speicher) und gefälschte Anthropic-API für die Oberflächentests.
// Läuft nur in Tests. Die App selbst kennt keinen Testmodus: sie spricht mit diesen Adressen wie mit den echten.
import http from 'node:http';

const PORT = Number(process.env.FAKE_PORT ?? 54399);
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'guy@flexunite.example', aud: 'authenticated', role: 'authenticated' };
const FIRMA = '22222222-2222-4222-8222-222222222222';

let z;
function zuruecksetzen(neu = {}) {
  z = {
    ki: 'ok', // ok | unlesbar | 401 | 429
    kiAufrufe: 0,
    tabellen: {
      mitglieder: [{ firma_id: FIRMA, user_id: USER.id, rolle: neu.rolle ?? 'verwalter' }],
      firmen: [{ id: FIRMA, name: 'flexunite' }],
      firmenprofile: [{ firma_id: FIRMA, was: 'IT-Infrastruktur', wen: 'KMU', tabu: '', einstellungen: neu.einstellungen ?? {} }],
      personen: [{ user_id: USER.id, stil: '' }],
      firmenschluessel_info: [{ firma_id: FIRMA, endung: neu.chiffre ? 'wxyz' : null, limit_pro_person: neu.limit ?? 30 }],
      verbrauch: [{ user_id: USER.id, firma_id: FIRMA, monat: '2026-12-01', posts: neu.posts ?? 0 }],
      entwuerfe: (neu.entwuerfe ?? []).map((e) => ({ user_id: USER.id, firma_id: FIRMA, ton: 'Fachlich', pruefen: [], quelle: null, ueberarbeitungen: 0, geplant: null, gepostet: false, ergebnis: null, serie: null, angebot: null, aus_notiz: false, ...e })),
      themen: [],
      einladungen: [],
    },
    chiffre: neu.chiffre ?? null,
    buchungen: new Map(),
    ...('ki' in neu ? { ki: neu.ki } : {}),
  };
}
zuruecksetzen();

const VARIANTEN = {
  varianten: [
    { titel: 'Direkt', text: 'Am Wochenende haben wir Citrix migriert. Montag lief alles, und das ist groß.', bildzeile: 'Montag lief alles' },
    { titel: 'Mit Frage', text: 'Wann habt ihr zuletzt ein Backup zurückgespielt?', bildzeile: 'Backup schon getestet?' },
    { titel: 'Persönlich', text: 'Ich schlafe besser, seit wir Restore-Tests machen.', bildzeile: 'Besser schlafen' },
  ],
  pruefen: ['Stimmt der Zeitpunkt der Migration?'],
};

function lesen(req) {
  return new Promise((ok) => { let s = ''; req.on('data', (c) => (s += c)); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { ok({}); } }); });
}
function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
}
function filter(zeilen, url) {
  let out = zeilen;
  for (const [k, v] of url.searchParams) {
    if (v.startsWith('eq.')) out = out.filter((r) => String(r[k]) === v.slice(3));
    if (v.startsWith('is.null')) out = out.filter((r) => r[k] == null);
  }
  return out;
}

const RPC = {
  einladung_einloesen: () => FIRMA,
  firmenschluessel_chiffre: () => z.chiffre,
  firmenschluessel_setzen: (a) => { z.chiffre = a.p_chiffre; z.tabellen.firmenschluessel_info[0].endung = a.p_endung; return null; },
  firmenschluessel_entfernen: () => { z.chiffre = null; z.tabellen.firmenschluessel_info[0].endung = null; return null; },
  limit_setzen: (a) => { z.tabellen.firmenschluessel_info[0].limit_pro_person = a.p_limit; return null; },
  verbrauch_buchen: () => {
    const v = z.tabellen.verbrauch[0], limit = z.tabellen.firmenschluessel_info[0].limit_pro_person;
    if (v.posts >= limit) return [{ erlaubt: false, posts: v.posts, limit_pro_person: limit, buchung: null }];
    v.posts += 1;
    const buchung = `55555555-5555-4555-8555-${String(z.buchungen.size + 1).padStart(12, '0')}`;
    z.buchungen.set(buchung, false);
    return [{ erlaubt: true, posts: v.posts, limit_pro_person: limit, buchung }];
  },
  verbrauch_zuruecknehmen: (a) => {
    if (z.buchungen.get(a.p_buchung) !== false) return null;
    z.buchungen.delete(a.p_buchung);
    const v = z.tabellen.verbrauch[0]; v.posts = Math.max(0, v.posts - 1); return null;
  },
  entwurf_speichern: (a) => {
    if (z.buchungen.get(a.p_buchung) !== false) return { __fehler: 'keine gültige Buchung' };
    z.buchungen.set(a.p_buchung, true);
    const t = z.tabellen.entwuerfe;
    const id = `33333333-3333-4333-8333-${String(t.length + 1).padStart(12, '0')}`;
    const x = a.p_extra ?? {};
    t.push({ id, user_id: USER.id, firma_id: FIRMA, titel: a.p_titel, ton: a.p_ton, varianten: a.p_varianten, pruefen: a.p_pruefen, quelle: a.p_quelle, ueberarbeitungen: 0, erstellt: '2026-12-18T10:00:00Z',
      geplant: null, gepostet: false, ergebnis: null, serie: x.serie ?? null, angebot: x.angebot ?? null, aus_notiz: !!x.aus_notiz });
    return id;
  },
  ueberarbeitung_zaehlen: (a) => {
    const e = z.tabellen.entwuerfe.find((x) => x.id === a.p_entwurf);
    if (!e || e.ueberarbeitungen >= 5) return false;
    e.ueberarbeitungen += 1;
    return true;
  },
  firma_verlassen: () => null,
  mitglieder_uebersicht: () => [{ user_id: USER.id, email: USER.email, rolle: z.tabellen.mitglieder[0].rolle, posts: z.tabellen.verbrauch[0].posts }],
  themen_speichern: (a) => {
    const t = z.tabellen.themen;
    const zeile = { firma_id: FIRMA, branche: a.p_branche, woche: a.p_woche, fokus: a.p_fokus ?? '', themen: a.p_themen, ohne_suche: a.p_ohne_suche, signatur: a.p_signatur };
    const i = t.findIndex((x) => x.branche === zeile.branche && x.woche === zeile.woche && x.fokus === zeile.fokus);
    if (i >= 0) t[i] = zeile; else t.push(zeile);
    return null;
  },
  hilfe_buchen: () => {
    z.hilfen = (z.hilfen ?? 0) + 1;
    return [{ erlaubt: z.hilfen <= (z.hilfenLimit ?? 40), limit_pro_tag: z.hilfenLimit ?? 40 }];
  },
  ueberarbeitung_zuruecknehmen: (a) => {
    const e = z.tabellen.entwuerfe.find((x) => x.id === a.p_entwurf);
    if (e && e.ueberarbeitungen > 0) e.ueberarbeitungen -= 1;
    return null;
  },
  mein_stand: () => [{ posts: z.tabellen.verbrauch[0].posts, limit_pro_person: z.tabellen.firmenschluessel_info[0].limit_pro_person, endung: z.tabellen.firmenschluessel_info[0].endung }],
};

function sse(res, text) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-fable-5-2', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  for (const teil of text.match(/[\s\S]{1,7}/g) ?? []) ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: teil } });
  ev('content_block_stop', { index: 0 });
  ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } });
  ev('message_stop', {});
  res.end();
}

async function anthropic(req, res, url) {
  const gezeigt = `${req.headers['x-api-key'] ?? ''} ${req.headers.authorization ?? ''}`;
  if (z.ki === '401' || !gezeigt.includes('sk-ant-api03-test-schluessel-wxyz')) {
    return json(res, 401, { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } });
  }
  if (url.pathname.startsWith('/v1/models/')) return json(res, 200, { id: 'claude-fable-5-2', type: 'model', display_name: 'Fable', created_at: '2026-01-01T00:00:00Z' });
  const body = await lesen(req);
  z.kiAufrufe += 1;
  if (z.ki === '429') return json(res, 429, { type: 'error', error: { type: 'rate_limit_error', message: 'langsam' } });
  const prompt = String(body.messages?.[0]?.content ?? '');
  let text;
  if (z.ki === 'unlesbar') text = 'Das kann ich leider nicht als JSON liefern.';
  else if (prompt.includes('"fragen"')) text = JSON.stringify({ fragen: ['Was war die größte Hürde?', 'Wie viele Leute waren beteiligt?', 'Was würdest du anders machen?'] });
  else if (prompt.includes('"vorschlaege"')) text = JSON.stringify({ note: 6, urteil: 'Konkret, aber das Problem fehlt.', vorschlaege: [{ text: 'Montag, 7 Uhr: kein Telefon klingelte nach der Citrix-Migration.', note: 8 }, { text: 'Ein Satz ohne Gewinn.', note: 5 }] });
  else if (prompt.includes('"folien"')) text = JSON.stringify({ folien: [{ titel: 'Die beste Migration bemerkt niemand', text: 'Ein Wochenende, keine Störung.' }, { titel: 'Generalprobe', text: 'Zwei Wochen vorher.' }, { titel: 'Und bei euch?', text: 'Was ist euer wichtigster Schritt?' }] });
  else if (prompt.includes('"antworten"')) text = JSON.stringify({ antworten: [{ art: 'Kurz und herzlich', text: 'Danke dir! Genau so war es.' }, { art: 'Mit Rückfrage', text: 'Wie testet ihr den Rückweg?' }], nachricht: prompt.includes('CHECKLISTE') ? 'Hallo, hier ist die Checkliste. Melde dich bei Fragen.' : '' });
  else if (prompt.includes('"themen"')) text = JSON.stringify({ themen: [{ rubrik: 'Sicherheit', titel: 'Neue Lücke in VPN-Gateways', warum: 'Viele KMU nutzen sie.', quelle_titel: 'Hersteller', quelle_url: 'https://example.com/advisory' }] });
  else if (prompt.includes('"varianten"')) text = JSON.stringify(VARIANTEN);
  else text = 'Kürzer: Citrix migriert, Montag lief alles. Groß.';
  if (body.stream) return sse(res, text);
  json(res, 200, { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-fable-5-2', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (p === '/__zustand' && req.method === 'POST') { zuruecksetzen(await lesen(req)); return json(res, 200, { ok: true }); }
  if (p === '/__zustand') return json(res, 200, { kiAufrufe: z.kiAufrufe, chiffre: z.chiffre, entwuerfe: z.tabellen.entwuerfe.length, einstellungen: z.tabellen.firmenprofile[0].einstellungen });
  if (p.startsWith('/v1/')) return anthropic(req, res, url);
  if (p === '/auth/v1/user') return req.headers.authorization ? json(res, 200, USER) : json(res, 401, { message: 'kein Token' });
  if (p.startsWith('/auth/v1/')) return json(res, 200, {});
  if (p.startsWith('/rest/v1/rpc/')) {
    const fn = RPC[p.slice('/rest/v1/rpc/'.length)];
    if (!fn) return json(res, 404, { message: 'unbekannte Funktion' });
    const ergebnis = fn(await lesen(req));
    if (ergebnis && ergebnis.__fehler) return json(res, 400, { message: ergebnis.__fehler });
    return json(res, 200, ergebnis);
  }
  if (p.startsWith('/rest/v1/')) {
    const name = p.slice('/rest/v1/'.length);
    const t = z.tabellen[name];
    if (!t) return json(res, 404, { message: 'unbekannte Tabelle ' + name });
    const einzel = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
    const antworte = (zeilen) => {
      if (!einzel) return json(res, 200, zeilen);
      if (zeilen.length === 1) return json(res, 200, zeilen[0]);
      return json(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${zeilen.length} rows` });
    };
    if (req.method === 'GET') return antworte(name === 'entwuerfe' ? [...filter(t, url)].reverse() : filter(t, url));
    if (req.method === 'POST') {
      const body = await lesen(req);
      const zeile = { ...body };
      if (name === 'entwuerfe') Object.assign(zeile, { id: `33333333-3333-4333-8333-${String(t.length + 1).padStart(12, '0')}`, ueberarbeitungen: 0, erstellt: '2026-12-18T10:00:00Z' });
      if (name === 'einladungen') Object.assign(zeile, { id: `44444444-4444-4444-8444-${String(t.length + 1).padStart(12, '0')}`, eingeloest: null });
      const konflikt = url.searchParams.get('on_conflict');
      const i = konflikt ? t.findIndex((r) => r[konflikt] === zeile[konflikt]) : -1;
      if (i >= 0) t[i] = { ...t[i], ...zeile }; else t.push(zeile);
      return antworte([zeile]);
    }
    if (req.method === 'PATCH') {
      const body = await lesen(req);
      const treffer = filter(t, url);
      for (const r of treffer) Object.assign(r, body);
      return antworte(treffer);
    }
    if (req.method === 'DELETE') {
      const weg = new Set(filter(t, url));
      z.tabellen[name] = t.filter((r) => !weg.has(r));
      return antworte([...weg]);
    }
  }
  json(res, 404, { message: 'nicht gefunden' });
}).listen(PORT, '127.0.0.1', () => console.log('fake-dienste auf', PORT));
