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
      entwuerfe: (neu.entwuerfe ?? []).map((e) => ({ user_id: USER.id, firma_id: FIRMA, ton: 'Fachlich', pruefen: [], quelle: null, ueberarbeitungen: 0, geplant: null, gepostet: false, ergebnis: null, serie: null, angebot: null, aus_notiz: false, saeule: null, linkedin_url: null, boost: null, autopilot: null, ...e })),
      ideen: (neu.ideen ?? []).map((i, n) => ({ id: `66666666-6666-4666-8666-${String(n + 1).padStart(12, '0')}`, user_id: USER.id, firma_id: FIRMA, verwendet: null, erstellt: `2026-12-1${n}T10:00:00Z`, ...i })),
      themen: [],
      einladungen: [],
    },
    chiffre: neu.chiffre ?? null,
    buchungen: new Map(),
    kosten: neu.kosten ?? [],
    anfragen: [],
    budgetUsd: neu.budgetUsd ?? 50,
    hilfen: neu.hilfen ?? 0,
    kontoGeloescht: false,
    hilfenLimit: neu.hilfenLimit ?? 40,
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
    if (v.startsWith('not.is.null')) out = out.filter((r) => r[k] != null);
    // Nur die Form, die der Kalender braucht: or=(gepostet.eq.true,geplant.not.is.null)
    if (k === 'or') out = out.filter((r) => v.slice(1, -1).split(',').some((b) => { const [f, ...rest] = b.split('.'); const w = rest.join('.'); return w === 'not.is.null' ? r[f] != null : w.startsWith('eq.') ? String(r[f]) === w.slice(3) : false; }));
  }
  // Wie Supabase: Sortierung nach erstellt und Obergrenze gelten wirklich
  if (String(url.searchParams.get('order')).startsWith('erstellt.')) { const s = url.searchParams.get('order').includes('desc') ? -1 : 1; out = [...out].sort((a, b) => s * String(a.erstellt).localeCompare(String(b.erstellt))); }
  if (url.searchParams.has('limit')) out = out.slice(0, Number(url.searchParams.get('limit')));
  return out;
}

const RPC = {
  einladung_einloesen: () => FIRMA,
  firmenschluessel_chiffre: () => z.chiffre,
  firmenschluessel_setzen: (a) => { z.chiffre = a.p_chiffre; if (a.p_themen_schloss) z.schloss = a.p_themen_schloss; z.tabellen.firmenschluessel_info[0].endung = a.p_endung; return null; },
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
      geplant: x.geplant ?? null, gepostet: false, ergebnis: null, serie: x.serie ?? null, angebot: x.angebot ?? null, aus_notiz: !!x.aus_notiz,
      saeule: x.saeule ?? null, autopilot: x.autopilot ?? null, linkedin_url: null, boost: null });
    return id;
  },
  ueberarbeitung_zaehlen: (a) => {
    const e = z.tabellen.entwuerfe.find((x) => x.id === a.p_entwurf);
    if (!e || e.ueberarbeitungen >= 5) return false;
    e.ueberarbeitungen += 1;
    return true;
  },
  firma_verlassen: () => null,
  konto_loeschen: () => { z.kontoGeloescht = true; return null; },
  mitglieder_uebersicht: () => [{ user_id: USER.id, email: USER.email, rolle: z.tabellen.mitglieder[0].rolle, posts: z.tabellen.verbrauch[0].posts, usd: summe() }],
  kosten_buchen: (a) => { z.kosten.push({ eingabe: a.p_eingabe, ausgabe: a.p_ausgabe, suchen: a.p_suchen, usd: a.p_usd }); return null; },
  budget_pruefen: () => [{ erreicht: summe() >= z.budgetUsd, budget_usd: z.budgetUsd }],
  firma_kosten: () => [{ kosten_usd: summe(), budget_usd: z.budgetUsd, hilfen_pro_tag: z.hilfenLimit }],
  kostenrahmen_setzen: (a) => { z.budgetUsd = a.p_budget; z.hilfenLimit = a.p_hilfen; return null; },
  variante_aendern: (a) => {
    const e = z.tabellen.entwuerfe.find((x) => x.id === a.p_entwurf);
    if (!e || !e.varianten[a.p_nr]) return false;
    const v = { ...e.varianten[a.p_nr] };
    for (const k of a.p_entfernen ?? []) delete v[k];
    e.varianten[a.p_nr] = { ...v, ...a.p_setzen };
    return true;
  },
  themen_speichern: (a) => {
    // Wie die Datenbank: ohne das Schloss des Servers wird nichts geschrieben, das erste Schloss gilt
    if (!a.p_schloss || (z.schloss && z.schloss !== a.p_schloss)) return { __fehler: 'falsches Schloss' };
    z.schloss = a.p_schloss;
    const t = z.tabellen.themen;
    const zeile = { firma_id: FIRMA, branche: a.p_branche, woche: a.p_woche, fokus: a.p_fokus ?? '', themen: a.p_themen, ohne_suche: a.p_ohne_suche, signatur: a.p_signatur };
    const i = t.findIndex((x) => x.branche === zeile.branche && x.woche === zeile.woche && x.fokus === zeile.fokus);
    if (i >= 0) t[i] = zeile; else t.push(zeile);
    return null;
  },
  autopilot_beginnen: () => { if (z.autopilotBegonnen) return false; z.autopilotBegonnen = true; return true; },
  autopilot_themen: (a) => a.p_themen.map((_, i) => i).slice(0, a.p_anzahl),
  hilfe_buchen: () => {
    if (z.hilfen >= z.hilfenLimit) return [{ erlaubt: false, limit_pro_tag: z.hilfenLimit }];
    z.hilfen += 1;
    return [{ erlaubt: true, limit_pro_tag: z.hilfenLimit }];
  },
  ueberarbeitung_zuruecknehmen: (a) => {
    const e = z.tabellen.entwuerfe.find((x) => x.id === a.p_entwurf);
    if (e && e.ueberarbeitungen > 0) e.ueberarbeitungen -= 1;
    return null;
  },
  mein_stand: () => [{ posts: z.tabellen.verbrauch[0].posts, limit_pro_person: z.tabellen.firmenschluessel_info[0].limit_pro_person, endung: z.tabellen.firmenschluessel_info[0].endung,
    hilfen_heute: z.hilfen, hilfen_pro_tag: z.hilfenLimit }],
};
function summe() { return z.kosten.reduce((s, k) => s + k.usd, 0); }

// vorher: fertige Blöcke vor dem Text, etwa die Treffer einer Websuche
function sse(res, text, vorher = []) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const ev = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`);
  ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-fable-5-2', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } });
  vorher.forEach((block, i) => { ev('content_block_start', { index: i, content_block: block }); ev('content_block_stop', { index: i }); });
  const n = vorher.length;
  ev('content_block_start', { index: n, content_block: { type: 'text', text: '' } });
  for (const teil of text.match(/[\s\S]{1,7}/g) ?? []) ev('content_block_delta', { index: n, delta: { type: 'text_delta', text: teil } });
  ev('content_block_stop', { index: n });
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
  z.anfragen.push({ effort: body.output_config?.effort ?? null, max_tokens: body.max_tokens, fallbacks: body.fallbacks ?? null, beta: req.headers['anthropic-beta'] ?? null });
  if (z.ki === '429') return json(res, 429, { type: 'error', error: { type: 'rate_limit_error', message: 'langsam' } });
  const prompt = String(body.messages?.[0]?.content ?? '');
  let text;
  if (z.ki === 'unlesbar') text = 'Das kann ich leider nicht als JSON liefern.';
  else if (prompt.includes('"fragen"')) text = JSON.stringify({ fragen: ['Was war die größte Hürde?', 'Wie viele Leute waren beteiligt?', 'Was würdest du anders machen?'] });
  else if (prompt.includes('"vorschlaege"')) text = JSON.stringify({ note: 6, urteil: 'Konkret, aber das Problem fehlt.', vorschlaege: [{ text: 'Montag, 7 Uhr: kein Telefon klingelte nach der Citrix-Migration.', note: 8 }, { text: 'Ein Satz ohne Gewinn.', note: 5 }] });
  else if (prompt.includes('"folien"')) text = JSON.stringify({ folien: [{ titel: 'Die beste Migration bemerkt niemand', text: 'Ein Wochenende, keine Störung.' }, { titel: 'Generalprobe', text: 'Zwei Wochen vorher.' }, { titel: 'Und bei euch?', text: 'Was ist euer wichtigster Schritt?' }] });
  else if (prompt.includes('"antworten"')) text = JSON.stringify({ antworten: [{ art: 'Kurz und herzlich', text: 'Danke dir! Genau so war es.' }, { art: 'Mit Rückfrage', text: 'Wie testet ihr den Rückweg?' }], nachricht: prompt.includes('CHECKLISTE') ? 'Hallo, hier ist die Checkliste. Melde dich bei Fragen.' : '' });
  else if (prompt.includes('"ideen"')) text = JSON.stringify({ ideen: ['Wie habt ihr die Benutzer vorgewarnt?', 'Bei uns war es [eure Erfahrung].', 'Ergänzung aus dem Support: Wiederherstellungscodes vorher drucken.', 'Nützlich für alle, die im Januar Handys tauschen.'] });
  else if (prompt.includes('"themen"')) text = JSON.stringify({ themen: [{ rubrik: 'Sicherheit', titel: 'Neue Lücke in VPN-Gateways', warum: 'Viele KMU nutzen sie.', quelle_titel: 'Hersteller', quelle_url: 'https://example.com/advisory' }] });
  else if (prompt.includes('"varianten"')) text = JSON.stringify(VARIANTEN);
  else text = 'Kürzer: Citrix migriert, Montag lief alles. Groß.';
  // Mit Websuche liefert die gefälschte KI auch einen Suchtreffer, auf den sich die Themen stützen
  const suche = (body.tools ?? []).some((t) => t.name === 'web_search')
    ? [{ type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://example.com/advisory', title: 'Hersteller', encrypted_content: 'x', page_age: null }] }]
    : [];
  if (body.stream) return sse(res, text, suche);
  json(res, 200, { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-fable-5-2', content: [...suche, { type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const p = url.pathname;
  if (p === '/__zustand' && req.method === 'POST') { zuruecksetzen(await lesen(req)); return json(res, 200, { ok: true }); }
  if (p === '/__zustand') return json(res, 200, { kiAufrufe: z.kiAufrufe, chiffre: z.chiffre, entwuerfe: z.tabellen.entwuerfe.length, einstellungen: z.tabellen.firmenprofile[0].einstellungen, kosten: z.kosten, anfragen: z.anfragen, budgetUsd: z.budgetUsd, hilfenLimit: z.hilfenLimit, kontoGeloescht: z.kontoGeloescht, ideen: z.tabellen.ideen, entwurfListe: z.tabellen.entwuerfe });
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
    // count: 'exact' mit head: true fragt nur die Zahl ab
    if (req.method === 'HEAD') { const n = filter(t, url).length; res.writeHead(200, { 'Content-Range': n ? `0-${n - 1}/${n}` : '*/0' }); return res.end(); }
    if (req.method === 'GET') return antworte(filter(t, url));
    if (req.method === 'POST') {
      const body = await lesen(req);
      const zeile = { ...body };
      if (name === 'entwuerfe') Object.assign(zeile, { id: `33333333-3333-4333-8333-${String(t.length + 1).padStart(12, '0')}`, ueberarbeitungen: 0, erstellt: '2026-12-18T10:00:00Z' });
      if (name === 'ideen') Object.assign(zeile, { id: `66666666-6666-4666-8666-${String(t.length + 1).padStart(12, '0')}`, user_id: USER.id, erstellt: '2026-12-23T10:00:00Z', verwendet: null });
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
