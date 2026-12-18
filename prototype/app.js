// Oberfläche des Prototyps. Alle Texte der KI und aus dem Netz werden nur als Text eingesetzt, nie als HTML.
import * as L from './logic.js';

const MODEL = 'claude-fable-5-2';
const VIEWS = [['neu', 'Neuer Post'], ['themen', 'Aktuelle Themen'], ['entwuerfe', 'Meine Entwürfe'], ['profil', 'Firmenprofil']];
// Nur beim Betrieb auf dem eigenen Server vorhanden, in Claude braucht es keinen Schlüssel
const SERVER = (window.claude && window.claude.einstellungen) || null;
// Wo die Daten liegen: 'onedrive' (SharePoint-App), 'server' (Docker), sonst Claude oder Browser
const ORT = (window.claude && window.claude.ort) || (SERVER ? 'server' : null);
if (ORT === 'onedrive') document.body.classList.add('eingebettet');
if (SERVER) VIEWS.push(['einstellungen', 'Einstellungen']);
const WUENSCHE = ['Kürzer', 'Lustiger', 'Fachlicher', 'Neu schreiben'];

const state = {
  view: 'neu', step: 1,
  f: { stich: '', ton: 'Fachlich', laenge: 'Mittel', branche: L.BRANCHEN[0] },
  fragen: [], antworten: ['', '', ''],
  result: null, v: 0,
  themen: null, themenStand: '', themenOhneSuche: false, meinung: {},
  profil: { was: '', wen: '', tabu: '' }, stil: '',
  drafts: [],
  schluessel: null,
  gruendlichkeit: L.GRUENDLICHKEIT[0],
  version: null,
};
let busy = null;      // Text der laufenden Arbeit oder null
let err = null;       // Fehlermeldung oder null
let hint = null;      // kurze Bestätigung
const dirty = { profil: false, stil: false };
const store = { db: null, uid: null, remote: false };

const $main = document.getElementById('main');
const $menu = document.getElementById('menu');
const $storage = document.getElementById('storage');

// ---------- kleine Helfer ----------
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const local = {
  get(key, fallback) { try { const v = localStorage.getItem('lpg.' + key); return v ? JSON.parse(v) : fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('lpg.' + key, JSON.stringify(value)); } catch { /* Speicher nicht verfügbar */ } },
};
function today() { return new Date().toISOString().slice(0, 10); }
function fail(e) {
  const code = e && e.code;
  if (code === 'not_granted') return 'Claude ist für diese Seite nicht freigegeben. Erlaube den Zugriff, wenn die Seite danach fragt, und versuche es noch einmal.';
  if (code === 'rate_limited') return 'Dein Claude-Limit ist gerade erreicht. Versuche es in ein paar Minuten noch einmal.';
  if (code === 'no_claude') return 'Claude ist in dieser Ansicht nicht erreichbar. Öffne die Seite direkt in Claude, während du angemeldet bist.';
  return (e && e.message) || 'Das hat nicht geklappt. Versuche es noch einmal.';
}

// ---------- Claude ----------
let samplePromise = null;
function getSample() {
  if (!samplePromise) samplePromise = window.claude && window.claude.use ? window.claude.use('sample') : Promise.resolve(null);
  return samplePromise;
}
async function needSample() {
  const s = await getSample();
  if (!s) throw Object.assign(new Error('Claude nicht erreichbar'), { code: 'no_claude' });
  return s;
}
async function askJson(prompt, extra) {
  const s = await needSample();
  const res = await s(prompt, Object.assign({ model: MODEL, modelTier: L.modelTierFuer(state.gruendlichkeit), cache: false }, extra || {}));
  return L.ohneEszett(L.extractJson(res.text));
}
async function run(label, fn) {
  if (busy) return;
  busy = label; err = null; hint = null; render();
  try { await fn(); } catch (e) { err = fail(e); } finally { busy = null; render(); }
}

// ---------- Speicher ----------
function loadLocal() {
  state.profil = Object.assign(state.profil, local.get('profil', {}));
  state.stil = local.get('stil', '');
  state.drafts = local.get('drafts', []);
  const t = local.get('themen', null);
  if (t && Array.isArray(t.themen)) { state.themen = t.themen; state.themenStand = t.stand || ''; state.themenOhneSuche = !!t.ohneSuche; }
}
function draftsPath() { return 'data/users/' + store.uid + '/lists/entwuerfe'; }
// Beim eigenen Server gilt dessen Stand für alle Geräte. Was nur in diesem Browser liegt, wird zuerst hochgeladen:
// beim ersten Mal alle bisherigen Entwürfe, später solche, bei denen das Speichern nicht geklappt hat.
const offen = {
  ids: () => local.get('offen', null) || local.get('drafts', []).map((d) => d.id),
  merke: (id) => local.set('offen', [...new Set([...offen.ids(), id])]),
  erledigt: (id) => local.set('offen', offen.ids().filter((x) => x !== id)),
};
async function ladeVomServer() {
  const { db } = store;
  for (const id of offen.ids()) {
    const d = local.get('drafts', []).find((x) => x.id === id);
    try { if (d) await db.doc(draftsPath() + '/' + id).set(d); } catch (e) { if (e.code !== 'ungueltig') throw e; }
    offen.erledigt(id);
  }
  // Auch ohne alte Entwürfe festhalten, dass die Übernahme erledigt ist. Sonst käme später Gelöschtes zurück.
  local.set('offen', []);
  const [p, e, d, k] = await Promise.all([db.doc('firma/profil').get(), db.doc('data/users/' + store.uid + '/einstellungen').get(), db.collection(draftsPath()).get(), db.doc('einstellungen/ki').get()]);
  if (k.exists) state.gruendlichkeit = k.data().gruendlichkeit;
  const uebernommen = local.get('profilUebernommen', false);
  // Einmalig: Felder, die auf dem Server noch leer sind, aus diesem Browser ergänzen
  const alt = uebernommen ? {} : Object.assign({ stil: local.get('stil', '') }, local.get('profil', {}));
  const profil = Object.fromEntries(['was', 'wen', 'tabu'].map((k) => [k, String((p.exists && p.data()[k]) || alt[k] || '')]));
  const stil = String((e.exists && e.data().stil) || alt.stil || '');
  if (!uebernommen) {
    if (alt.was || alt.wen || alt.tabu) await db.doc('firma/profil').set(profil);
    if (alt.stil) await db.doc('data/users/' + store.uid + '/einstellungen').set({ stil });
    local.set('profilUebernommen', true);
  }
  if (!dirty.profil) state.profil = profil;
  if (!dirty.stil) state.stil = stil;
  state.drafts = d.docs.map((x) => x.data()).sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
  local.set('drafts', state.drafts.slice(0, 50));
}
// Holt Änderungen anderer Geräte, aber nie, während jemand schreibt oder Claude arbeitet
async function frischeAuf() {
  if (!SERVER || !store.db || busy) return;
  try { await ladeVomServer(); store.remote = true; } catch { return; }
  const tippt = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  const feld = document.getElementById('schluessel');
  if (!busy && !tippt && !(feld && feld.value) && ['entwuerfe', 'profil', 'einstellungen'].includes(state.view)) render();
}
async function initStore() {
  try {
    if (!(window.claude && window.claude.use)) return;
    const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!db || !user) return;
    const uid = await user.id();
    if (!uid) return;
    store.db = db; store.uid = uid;
    if (SERVER) { await ladeVomServer(); store.remote = true; render(); return; }
    const [p, e, d] = await Promise.all([
      db.doc('firma/profil').get(),
      db.doc('data/users/' + uid + '/einstellungen').get(),
      db.collection(draftsPath()).get(),
    ]);
    store.remote = true;
    if (p.exists && !dirty.profil) state.profil = Object.assign({ was: '', wen: '', tabu: '' }, p.data());
    if (e.exists && !dirty.stil) state.stil = String(e.data().stil || '');
    const remoteDrafts = (d.docs || []).map((x) => x.data()).filter((x) => x && x.id);
    if (remoteDrafts.length) state.drafts = remoteDrafts.sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
  } catch (e) { store.remote = false; if (e && e.code === 'keine_freigabe') err = e.message; }
  render();
}
async function saveProfil() {
  err = null;
  local.set('profil', state.profil); local.set('stil', state.stil);
  let remoteOk = false; let fehlerAblage = null;
  if (store.remote) {
    try {
      await store.db.doc('firma/profil').set(Object.assign({}, state.profil));
      await store.db.doc('data/users/' + store.uid + '/einstellungen').set({ stil: state.stil });
      remoteOk = true;
    } catch (e) { remoteOk = false; fehlerAblage = e; }
  }
  if (SERVER && !remoteOk) { hint = null; err = L.ablageFehler(ORT, fehlerAblage, 'Das Profil ist noch nicht gespeichert, versuche es noch einmal.'); render(); return; }
  dirty.profil = false; dirty.stil = false;
  hint = remoteOk ? 'Profil gespeichert.' : 'Profil in diesem Browser gespeichert.';
  render();
}
async function saveDraft(draft) {
  const i = state.drafts.findIndex((d) => d.id === draft.id);
  if (i >= 0) state.drafts[i] = draft; else state.drafts.unshift(draft);
  if (!SERVER) state.drafts = state.drafts.slice(0, 50);
  local.set('drafts', state.drafts.slice(0, 50));
  if (SERVER) {
    try { await store.db.doc(draftsPath() + '/' + draft.id).set(JSON.parse(JSON.stringify(draft))); offen.erledigt(draft.id); }
    catch (e) { offen.merke(draft.id); err = L.ablageFehler(ORT, e, 'Der Entwurf liegt erst in diesem Browser und wird später nachgereicht.'); renderStatus(); }
  } else if (store.remote) { try { await store.db.doc(draftsPath() + '/' + draft.id).set(JSON.parse(JSON.stringify(draft))); } catch { /* bleibt lokal */ } }
}
async function deleteDraft(id) {
  if (SERVER) {
    try { await store.db.doc(draftsPath() + '/' + id).delete(); offen.erledigt(id); err = null; }
    catch (e) { err = L.ablageFehler(ORT, e, 'Der Entwurf ist noch nicht gelöscht.'); renderStatus(); return; }
  }
  state.drafts = state.drafts.filter((d) => d.id !== id);
  local.set('drafts', state.drafts);
  if (store.remote && !SERVER) { try { await store.db.doc(draftsPath() + '/' + id).delete(); } catch { /* bleibt lokal */ } }
  if (state.result && state.result.id === id) state.result = null;
  render();
}

// ---------- Abläufe ----------
function go(view) {
  state.view = view; err = null; hint = null;
  if (view === 'einstellungen' && SERVER && SERVER.version) ladeVersion();
  if (view === 'entwuerfe' || view === 'profil' || view === 'einstellungen') frischeAuf();
  if (location.hash !== '#' + view) { try { history.replaceState(null, '', '#' + view); } catch { location.hash = view; } }
  render(); $main.focus();
}
function askQuestions() {
  if (!L.clip(state.f.stich)) { err = 'Schreib zuerst ein paar Stichworte, zum Beispiel „Citrix-Migration am Wochenende“.'; render(); return; }
  run('Claude überlegt sich drei Rückfragen', async () => {
    const value = await askJson(L.buildQuestionsPrompt({ stichworte: state.f.stich, ton: state.f.ton, branche: state.f.branche, profil: state.profil }), { modelTier: 'quick' });
    state.fragen = L.parseQuestions(value);
    state.antworten = ['', '', ''];
    state.step = 2;
  });
}
function newId() { return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function writePost(thema) {
  const label = thema ? 'Claude schreibt drei Varianten zum Thema' : 'Claude schreibt drei Varianten';
  run(label, async () => {
    const value = await askJson(L.buildPostPrompt({
      stichworte: state.f.stich, ton: state.f.ton, laenge: state.f.laenge, branche: state.f.branche,
      profil: state.profil, stil: state.stil,
      antworten: state.fragen.map((frage, i) => ({ frage, antwort: state.antworten[i] })),
      thema: thema || null, meinung: thema ? state.meinung[thema.titel] : '',
    }));
    const parsed = L.parseVariants(value);
    state.result = {
      id: newId(), erstellt: new Date().toISOString(),
      titel: thema ? thema.titel : L.clip(state.f.stich).slice(0, 80), ton: state.f.ton,
      varianten: parsed.varianten, pruefen: parsed.pruefen,
      quelle: thema && thema.quelle_url ? { titel: thema.quelle_titel || thema.quelle_url, url: thema.quelle_url } : null,
      ausThema: !!thema,
    };
    state.v = 0; state.step = 3; state.view = 'neu';
    await saveDraft(state.result);
  });
}
function refine(wunsch) {
  const r = state.result; if (!r) return;
  run('Claude überarbeitet den Post: ' + wunsch, async () => {
    const s = await needSample();
    const target = document.getElementById('post');
    const res = await s(L.buildRefinePrompt({ text: r.varianten[state.v].text, wunsch, profil: state.profil }),
      { model: MODEL, modelTier: L.modelTierFuer(state.gruendlichkeit), cache: false, onText: ({ text }) => { const el = document.getElementById('post') || target; if (el && text) el.textContent = L.ohneEszett(text); } });
    const text = L.ohneEszett(String(res.text || '')).trim();
    if (!text) throw new Error('Claude hat keinen Text geliefert. Versuche es noch einmal.');
    r.varianten[state.v].text = text;
    await saveDraft(r);
  });
}
function findTopics() {
  run('Claude sucht aktuelle Themen im Netz. Das dauert bis zu einer Minute', async () => {
    const s = await needSample();
    let canSearch = false;
    try { canSearch = !!(await s.limits()).webSearch; } catch { canSearch = false; }
    const value = await askJson(L.buildTopicsPrompt({ branche: state.f.branche, heute: today() }), canSearch ? { webSearch: true, modelTier: 'default' } : { modelTier: 'default' });
    state.themen = L.parseTopics(value);
    state.themenStand = today(); state.themenOhneSuche = !canSearch;
    local.set('themen', { themen: state.themen, stand: state.themenStand, ohneSuche: state.themenOhneSuche });
  });
}
async function copyPost(btn) {
  const text = state.result.varianten[state.v].text;
  try { await navigator.clipboard.writeText(text); hint = 'Kopiert. Jetzt in LinkedIn einfügen.'; }
  catch {
    const el = document.getElementById('post');
    const range = document.createRange(); range.selectNodeContents(el);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
    hint = 'Der Text ist markiert. Drück Strg+C (Mac: Cmd+C), um ihn zu kopieren.';
    renderStatus(); return;
  }
  render();
}

// ---------- Einstellungen (nur eigener Server) ----------
async function ladeEinstellungen() {
  try { state.schluessel = await SERVER.status(); } catch (e) { err = fail(e); }
  // Nicht neu zeichnen, während jemand tippt
  const feld = document.getElementById('schluessel');
  if (state.view === 'einstellungen' && !(feld && feld.value)) render();
}
async function ladeVersion() {
  try { state.version = await SERVER.version(); } catch { /* während des Neustarts nicht erreichbar, der letzte Stand bleibt stehen */ }
  zeichneVersion();
}
// Während eines Updates startet der Server neu, deshalb regelmässig nachfragen, bis er fertig ist.
// «vorher» ist die Zeit des letzten Laufs: Erst ein neueres Ergebnis gehört zu diesem Update.
let updateVorher = null;
async function startUpdate() {
  updateVorher = (state.version.letzter && state.version.letzter.zeit) || '';
  state.updateMeldung = 'Das Update ist angefordert und startet innerhalb einer Minute …'; zeichneVersion();
  const ende = Date.now() + 10 * 60000;
  try {
    state.version = await SERVER.aktualisieren();
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 2000));
      try { state.version = await SERVER.version(); } catch { state.updateMeldung = 'Die App startet neu …'; zeichneVersion(); if (Date.now() > ende) break; continue; }
      const s = state.version;
      if (!s.angefordert && !s.laeuft && s.letzter && s.letzter.zeit !== updateVorher) { state.updateMeldung = null; break; }
      if (s.laeuft) state.updateMeldung = 'Das Update läuft. Das dauert meist unter einer Minute …';
      if (Date.now() > ende) { state.updateMeldung = 'Das Update hat sich nicht gemeldet. Ist der Benutzer auf dem Rechner angemeldet, und läuft die geplante Aufgabe?'; break; }
      zeichneVersion();
    }
  } catch (e) { state.updateMeldung = fail(e); }
  state.updateFertig = true;
  updateVorher = null; zeichneVersion();
}
function versionText(v) { return v.version + (v.datum ? ' vom ' + new Date(v.datum).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' }) : '') + (v.titel ? ': ' + v.titel : ''); }
function versionBlock() {
  const s = state.version; const laeuft = updateVorher !== null;
  if (!s) return h('div', { id: 'version' });
  const neu = s.neu;
  return h('div', { id: 'version', class: 'card', 'aria-live': 'polite' }, h('h2', null, 'Version'),
    h('p', { class: 'small' }, 'Auf diesem Server: ', s.laufend ? versionText(s.laufend) : 'unbekannt'),
    h('p', { class: 'small' }, 'Neueste auf GitHub: ', s.neueste ? versionText(neu ? { ...s.neueste, titel: null } : s.neueste) : 'gerade nicht abrufbar'),
    neu ? h('p', { class: 'small' }, 'Neu darin:') : null,
    neu ? h('ul', { class: 'small' }, s.neuerungen.slice(0, 8).map((t) => h('li', null, t))) : null,
    state.updateMeldung ? h('p', { class: laeuft ? 'busy' : 'notice' }, state.updateMeldung)
      : state.updateFertig && s.letzter ? h('p', { class: s.letzter.ok ? 'small' : 'notice' }, s.letzter.meldung)
      : s.neueste && s.laufend ? h('p', { class: 'small' }, neu === null ? 'Der Vergleich mit GitHub ist gerade nicht möglich. Versuche es in einer Minute noch einmal.' : neu ? 'Es gibt eine neue Version.' : 'Du hast die neueste Version.') : null,
    s.aenderbar && s.eingerichtet ? h('div', { class: 'row' },
      h('button', { class: 'btn' + (neu ? ' primary' : ''), type: 'button', disabled: laeuft, onclick: startUpdate }, neu ? 'Jetzt aktualisieren' : 'Nach Updates suchen'),
      state.updateFertig && !laeuft ? h('button', { class: 'btn', type: 'button', onclick: () => location.reload() }, 'Seite neu laden') : null) : null,
    h('p', { class: 'dim' }, !s.eingerichtet ? 'Updates aus der App sind auf diesem Rechner noch nicht eingerichtet, siehe README.'
      : s.aenderbar ? 'Die App sucht auch von selbst alle 15 Minuten nach Updates.'
      : 'Die App aktualisiert sich alle 15 Minuten von selbst. Sofort geht es nur direkt auf dem Rechner, auf dem die App läuft, unter http://localhost:8091/#einstellungen.'));
}
function zeichneVersion() { const alt = document.getElementById('version'); if (alt) alt.replaceWith(versionBlock()); }
function saveSchluessel() {
  const wert = document.getElementById('schluessel').value.trim();
  if (!wert) { err = 'Füg zuerst den Schlüssel ein.'; render(); return; }
  run('Der Schlüssel wird geprüft', async () => {
    state.schluessel = await SERVER.speichern(wert);
    hint = 'Schlüssel geprüft und gespeichert. Du kannst jetzt Posts schreiben.';
  });
}
function saveGruendlichkeit(wert) {
  run('Die Gründlichkeit wird gespeichert', async () => {
    if (!store.db) throw new Error(L.ablageFehler(ORT, null, 'Lade die Seite neu und versuche es noch einmal.'));
    await store.db.doc('einstellungen/ki').set({ gruendlichkeit: wert });
    state.gruendlichkeit = wert;
    hint = 'Gespeichert. Claude schreibt ab jetzt mit Gründlichkeit «' + wert + '».';
  });
}
function deleteSchluessel() {
  run('Der Schlüssel wird entfernt', async () => {
    state.schluessel = await SERVER.entfernen();
    hint = 'Der gespeicherte Schlüssel ist entfernt.';
  });
}

// ---------- Bild zum Post ----------
const BILD = { size: 1200, pad: 96, bg: '#050705', glow: '#1a2a0c', green: '#8FDC3C', white: '#ffffff', font: '"Schibsted Grotesk", system-ui, sans-serif' };
function drawX(ctx, x, y, s) { // das Knoten-X aus dem Logo, s = Kantenlänge
  const u = s / 40;
  ctx.strokeStyle = BILD.green; ctx.fillStyle = BILD.green; ctx.lineWidth = 4.5 * u;
  ctx.beginPath(); ctx.moveTo(x + 7 * u, y + 9 * u); ctx.lineTo(x + 27 * u, y + 30 * u);
  ctx.moveTo(x + 34 * u, y + 5 * u); ctx.lineTo(x + 7 * u, y + 34 * u); ctx.stroke();
  for (const [rx, ry] of [[2, 4], [29, 0], [2, 29], [22, 25]]) ctx.fillRect(x + rx * u, y + ry * u, 10 * u, 10 * u);
}
function drawLogo(ctx, x, y, size) { // Wortmarke: fle + X + unite, y = Grundlinie
  ctx.font = '800 ' + size + 'px ' + BILD.font; ctx.fillStyle = BILD.white; ctx.textBaseline = 'alphabetic';
  ctx.fillText('fle', x, y);
  const w1 = ctx.measureText('fle').width; const xs = size * 1.05;
  drawX(ctx, x + w1 + size * 0.03, y - xs * 0.86, xs);
  ctx.fillStyle = BILD.white; ctx.fillText('unite', x + w1 + xs + size * 0.04, y);
}
async function drawBild(canvas, zeile) {
  const S = BILD.size, P = BILD.pad; canvas.width = S; canvas.height = S;
  try { await Promise.all([document.fonts.load('900 96px "Schibsted Grotesk"'), document.fonts.load('800 56px "Schibsted Grotesk"')]); } catch { /* Ersatzschrift */ }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = BILD.bg; ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * 0.55, S * 0.5, 0, S * 0.55, S * 0.5, S * 0.7);
  g.addColorStop(0, BILD.glow); g.addColorStop(1, 'rgba(5,7,5,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  drawLogo(ctx, P, P + 50, 60);
  // Schlagzeile: grösste Schrift, mit der sie in höchstens sechs Zeilen passt
  let size = 112, lines = [];
  for (; size >= 56; size -= 8) {
    ctx.font = '900 ' + size + 'px ' + BILD.font;
    lines = L.wrapText(zeile, S - 2 * P, (t) => ctx.measureText(t).width);
    if (lines.length <= 6 && lines.every((t) => ctx.measureText(t).width <= S - 2 * P)) break;
  }
  const lh = size * 1.12; const blockH = lines.length * lh;
  let y = Math.max(P + 170, (S - blockH) / 2 + size * 0.2);
  ctx.fillStyle = BILD.white; ctx.textBaseline = 'alphabetic';
  for (const t of lines.slice(0, 7)) { ctx.fillText(t, P, y + size * 0.8); y += lh; }
  // Knotenlinie unten, das Motiv aus dem Logo
  const by = S - P - 14; ctx.fillStyle = BILD.green; ctx.fillRect(P, by, 28, 28);
  ctx.fillRect(P + 28, by + 11, S - 2 * P - 56, 6); ctx.fillRect(S - P - 28, by, 28, 28);
}
function redrawBild() {
  const c = document.getElementById('bild'); const r = state.result;
  if (c && r) drawBild(c, r.varianten[state.v].bildzeile || '');
}
async function saveBild() {
  const c = document.getElementById('bild'); if (!c) return;
  try {
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl || !blob) throw new Error('nicht verfügbar');
    await dl.save({ filename: 'linkedin-post-bild.png', data: blob });
    hint = 'Bild gespeichert. Häng es in LinkedIn an deinen Post an.';
  } catch { hint = 'Speichern ging hier nicht direkt. Klick mit der rechten Maustaste auf das Bild und wähl «Bild speichern unter».'; }
  renderStatus();
}

// ---------- Zeichnen ----------
function chips(label, options, current, pick) {
  return h('div', { class: 'field', role: 'group', 'aria-label': label },
    h('div', { class: 'legend' }, label),
    h('div', { class: 'chips' }, options.map((o) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(o === current), onclick: () => { pick(o); render(); } }, o))));
}
function area(id, label, value, rows, oninput, placeholder) {
  return h('div', { class: 'field' }, h('label', { for: id }, label),
    h('textarea', { id, rows: String(rows), value, placeholder, maxlength: String(L.MAX_INPUT), oninput: (e) => oninput(e.target.value) }));
}
function statusBlock() {
  return h('div', { id: 'status', 'aria-live': 'polite' },
    busy ? h('p', { class: 'busy' }, busy + ' …') : null,
    err ? h('p', { class: 'notice', role: 'alert' }, err) : null,
    hint ? h('p', { class: 'small' }, hint) : null);
}
function renderStatus() { const old = document.getElementById('status'); if (old) old.replaceWith(statusBlock()); }
function tonUndLaenge() {
  return h('div', { class: 'split' },
    chips('Ton', L.TOENE, state.f.ton, (o) => { state.f.ton = o; }),
    chips('Länge', L.LAENGEN, state.f.laenge, (o) => { state.f.laenge = o; }));
}
function steps() {
  return h('ol', { class: 'steps', 'aria-label': 'Schritte' }, ['Stichworte', 'Rückfragen', 'Varianten'].map((l, i) =>
    h('li', { class: (i < state.step ? 'done ' : '') + (i < state.step - 1 ? 'passed' : ''), 'aria-current': i === state.step - 1 ? 'step' : null }, l)));
}
function viewNeu() {
  if (state.step === 3 && state.result) return viewResult();
  if (state.step === 2 && state.fragen.length === 3) {
    return h('div', { class: 'col' }, steps(),
      h('div', null, h('h1', null, 'Drei kurze Rückfragen'), h('p', { class: 'lead' }, 'Antworte so, wie du es einem Kollegen am Kaffeeautomaten erzählen würdest. Du kannst Fragen auch leer lassen.')),
      h('div', { class: 'fragen' }, state.fragen.map((frage, i) => h('div', { class: 'card' }, area('a' + i, (i + 1) + '. ' + frage, state.antworten[i], 3, (v) => { state.antworten[i] = v; })))),
      statusBlock(),
      h('div', { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: () => writePost(null) }, 'Drei Varianten schreiben'),
        h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: () => { state.step = 1; render(); } }, 'Zurück')));
  }
  state.step = 1;
  return h('div', { class: 'col' }, steps(),
    h('div', null, h('h1', null, 'Worüber willst du posten?'), h('p', { class: 'lead' }, 'Zwei, drei Stichworte reichen. Den Rest fragt dich das Tool.')),
    h('div', { class: 'neu' }, h('div', { class: 'neu-haupt' },
    h('div', { class: 'panel' },
      area('stich', 'Deine Stichworte', state.f.stich, 3, (v) => { state.f.stich = v; }, 'z. B. Citrix-Migration am Wochenende, Montag lief alles'),
      h('div', { class: 'trenner' }),
      tonUndLaenge(),
      h('div', { class: 'field', style: 'max-width: 320px' }, h('label', { for: 'branche' }, 'Branche'),
        h('select', { id: 'branche' }, L.BRANCHEN.map((b) => h('option', null, b)), ['Handwerk', 'Beratung', 'Industrie'].map((b) => h('option', { disabled: true }, b + ' (kommt später)'))))),
    statusBlock(),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: askQuestions }, 'Weiter zu den Rückfragen'),
      h('button', { class: 'btn', type: 'button', onclick: () => go('themen') }, 'Keine Idee? Aktuelle Themen ansehen'))),
    neuSeite()));
}
function neuSeite() {
  const zuletzt = state.drafts.slice(0, 4);
  return h('aside', { class: 'neu-seite', 'aria-label': 'Hilfe und letzte Entwürfe' },
    h('div', { class: 'card' }, h('h2', null, 'Gute Stichworte'),
      h('ul', { class: 'tipps' },
        h('li', null, h('strong', null, 'Was ist passiert?'), ' Ein Projekt, ein Fehler, eine Frage vom Kunden.'),
        h('li', null, h('strong', null, 'Was war überraschend?'), ' Daran bleiben Leser hängen.'),
        h('li', null, h('strong', null, 'Wem hilft es?'), ' Zum Beispiel IT-Leitern oder Kollegen im Support.')),
      h('p', { class: 'dim' }, 'Zahlen und Namen gibst du selbst vor. Das Tool soll keine erfinden.')),
    zuletzt.length ? h('div', { class: 'card' }, h('h2', null, 'Zuletzt geschrieben'),
      h('ul', { class: 'zuletzt' }, zuletzt.map((d) => h('li', null,
        h('button', { type: 'button', onclick: () => { state.result = d; state.v = 0; state.step = 3; render(); } },
          h('span', null, d.titel || 'Ohne Titel'), h('small', null, String(d.erstellt || '').slice(0, 10).split('-').reverse().join('.')))))),
      h('button', { class: 'linkknopf', type: 'button', onclick: () => go('entwuerfe') }, 'Alle Entwürfe ansehen')) : null);
}
function viewResult() {
  const r = state.result; const v = r.varianten[state.v] || r.varianten[0];
  if (typeof v.bildzeile !== 'string') v.bildzeile = L.bildzeileOderErsterSatz(v);
  return h('div', { class: 'col' }, r.ausThema ? null : steps(),
    h('div', null, h('h1', null, 'Dein Post in drei Varianten'), h('p', { class: 'lead' }, 'Jede Variante beginnt anders. Der erste Satz entscheidet, ob jemand weiterliest.')),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Variante' }, r.varianten.map((x, i) =>
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(i === state.v), disabled: !!busy, onclick: () => { state.v = i; hint = null; render(); } }, x.titel))),
    h('div', { class: 'result' },
      h('div', { class: 'left' },
        h('div', { class: 'preview' },
          h('div', { class: 'who' }, h('div', { class: 'avatar', 'aria-hidden': 'true' }, 'in'), h('div', null, h('strong', null, 'Vorschau'), h('small', null, 'So erscheint der Text auf LinkedIn'))),
          h('p', { class: 'post', id: 'post' }, v.text)),
        h('div', { class: 'card' }, h('h2', null, 'Bild zum Post'),
          h('p', { class: 'small' }, 'Mit Logo und Farben von flexunite. Lade es herunter und häng es in LinkedIn an den Post an.'),
          h('canvas', { id: 'bild', class: 'bild', width: '1200', height: '1200', role: 'img', 'aria-label': 'Bild zum Post mit flexunite-Logo und der Schlagzeile' }),
          h('div', { class: 'field' }, h('label', { for: 'bildzeile' }, 'Schlagzeile auf dem Bild'),
            h('input', { type: 'text', id: 'bildzeile', value: v.bildzeile || '', maxlength: String(L.BILDZEILE_MAX), oninput: (e) => { v.bildzeile = L.ohneEszett(e.target.value); redrawBild(); }, onchange: () => saveDraft(r) })),
          h('button', { class: 'btn outline small', type: 'button', style: 'align-self: flex-start', onclick: saveBild }, 'Bild herunterladen'))),
      h('div', { class: 'tools' },
        h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: (e) => copyPost(e.currentTarget) }, 'Text kopieren'),
        h('div', { class: 'pair' }, WUENSCHE.map((w) => h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => refine(w) }, w))),
        statusBlock(),
        h('div', { class: 'card check' }, h('h2', null, 'Bitte vor dem Posten prüfen'),
          r.pruefen.length ? h('ul', null, r.pruefen.map((p) => h('li', null, p))) : h('p', { class: 'small' }, 'Claude hat nichts Auffälliges gefunden. Lies trotzdem einmal gegen.'),
          r.quelle ? h('p', { class: 'small' }, 'Quelle: ', h('a', { href: L.safeUrl(r.quelle.url), target: '_blank', rel: 'noopener noreferrer' }, r.quelle.titel)) : null),
        h('p', { class: 'dim' }, 'Das Tool soll keine Zahlen, Kunden oder Zitate erfinden. Verlass dich trotzdem nicht blind darauf.'),
        h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: () => { state.step = 1; state.result = null; state.f.stich = ''; state.fragen = []; render(); } }, 'Neuen Post beginnen'))));
}
function viewThemen() {
  const list = state.themen || [];
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Diese Woche aktuell'), h('p', { class: 'lead' }, 'Claude sucht im Netz nach frischen Themen für ' + state.f.branche + '. Zu jedem Thema schreibt es dir einen Entwurf, der zu deinem Firmenprofil passt.')),
    tonUndLaenge(),
    h('div', { class: 'row' },
      h('button', { class: 'btn ' + (list.length ? '' : 'primary'), type: 'button', disabled: !!busy, onclick: findTopics }, list.length ? 'Neu suchen' : 'Aktuelle Themen suchen'),
      state.themenStand ? h('span', { class: 'dim' }, 'Stand: ' + state.themenStand) : null),
    statusBlock(),
    state.themenOhneSuche && list.length ? h('p', { class: 'notice' }, 'Die Websuche war hier nicht verfügbar. Diese Themen stammen aus Claudes Gedächtnis und können veraltet sein. Bitte besonders gründlich prüfen.') : null,
    list.length ? h('div', { class: 'grid' }, list.map((t, i) => h('div', { class: 'card' },
      t.rubrik ? h('div', { class: 'rubrik' }, t.rubrik) : null,
      h('h2', null, t.titel),
      t.warum ? h('p', { class: 'small' }, t.warum) : null,
      h('p', { class: 'dim' }, 'Quelle: ', t.quelle_url ? h('a', { href: t.quelle_url, target: '_blank', rel: 'noopener noreferrer' }, t.quelle_titel || t.quelle_url) : (t.quelle_titel || 'keine Angabe')),
      h('div', { class: 'field' }, h('label', { for: 'm' + i, class: 'dim' }, 'Deine Meinung dazu in einem Satz (freiwillig)'),
        h('input', { type: 'text', id: 'm' + i, value: state.meinung[t.titel] || '', maxlength: '300', oninput: (e) => { state.meinung[t.titel] = e.target.value; } })),
      h('button', { class: 'btn outline small', type: 'button', disabled: !!busy, style: 'align-self: flex-start', onclick: () => writePost(t) }, 'Entwurf schreiben'))))
      : (busy ? null : h('p', { class: 'small' }, 'Noch keine Themen geladen. Die Suche startet erst, wenn du auf den Knopf drückst.')));
}
function viewEntwuerfe() {
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Meine Entwürfe'), h('p', { class: 'lead' }, ORT === 'server' ? 'Alles, was mit dieser App erzeugt wurde. Alle Geräte im Netz sehen dieselbe Liste.' : 'Alles, was du erzeugt hast. Nur du siehst diese Liste.')),
    statusBlock(),
    state.drafts.length ? h('div', { class: 'grid' }, state.drafts.map((d) => h('div', { class: 'card' },
      h('div', { class: 'rubrik' }, String(d.erstellt || '').slice(0, 10) + (d.ton ? ', ' + d.ton : '')),
      h('h2', null, d.titel || 'Ohne Titel'),
      h('p', { class: 'small' }, String((d.varianten && d.varianten[0] && d.varianten[0].text) || '').slice(0, 140) + ' …'),
      h('div', { class: 'row' },
        h('button', { class: 'btn outline small', type: 'button', onclick: () => { state.result = d; state.v = 0; state.step = 3; go('neu'); } }, 'Öffnen'),
        h('button', { class: 'btn small', type: 'button', onclick: () => deleteDraft(d.id) }, 'Löschen')))))
      : h('div', { class: 'card' }, h('p', { class: 'small' }, 'Noch keine Entwürfe. Dein erster Post ist drei Minuten entfernt.'),
          h('button', { class: 'btn primary', type: 'button', style: 'align-self: flex-start', onclick: () => go('neu') }, 'Neuen Post beginnen')));
}
function viewProfil() {
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Firmenprofil'), h('p', { class: 'lead' }, 'Einmal ausfüllen. Danach passt jeder Post zu eurer Firma und zu deiner Stimme.')),
    h('div', { class: 'grid' },
      area('p-was', 'Was macht ihr?', state.profil.was, 3, (v) => { state.profil.was = v; dirty.profil = true; }, 'z. B. IT-Infrastruktur und digitale Arbeitsplätze'),
      area('p-wen', 'Für wen?', state.profil.wen, 3, (v) => { state.profil.wen = v; dirty.profil = true; }, 'z. B. mittelständische Firmen ohne grosse IT-Abteilung'),
      area('p-tabu', 'Wörter und Themen, die tabu sind', state.profil.tabu, 3, (v) => { state.profil.tabu = v; dirty.profil = true; }, 'z. B. „disruptiv“, Kundennamen ohne Freigabe'),
      area('p-stil', 'Dein Stil: zwei, drei eigene Texte einfügen', state.stil, 3, (v) => { state.stil = v; dirty.stil = true; }, 'Mails, alte Posts oder Blogtexte von dir')),
    h('p', { class: 'dim' }, ORT === 'onedrive' && store.remote ? 'Die Angaben liegen in deinem OneDrive und gelten nur für dich.' : SERVER && store.remote ? 'Die Angaben liegen auf dem Server und gelten auf allen Geräten, die diese App öffnen.' : store.remote ? 'Die ersten drei Felder gelten für alle Kollegen, die diese Seite nutzen. Deine Stilvorlage siehst nur du.' : 'Die Angaben bleiben in diesem Browser.'),
    statusBlock(),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: saveProfil }, 'Profil speichern')));
}
function viewEinstellungen() {
  const s = state.schluessel;
  const stand = { app: 'Ein Schlüssel ist hinterlegt.', env: 'Ein Schlüssel aus der Datei .env ist in Gebrauch.' };
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Einstellungen'), h('p', { class: 'lead' }, 'Damit Claude Posts schreiben kann, braucht die App einen Anthropic-API-Schlüssel. Die Aufrufe werden über dein Anthropic-Konto abgerechnet.')),
    s ? h('div', { class: 'card' }, h('h2', null, 'Anthropic-API-Schlüssel'),
      h('p', { class: 'small' }, stand[s.quelle] || 'Es ist noch kein Schlüssel hinterlegt.'),
      s.aenderbar ? [
        h('div', { class: 'field' }, h('label', { for: 'schluessel' }, s.quelle ? 'Neuen Schlüssel eingeben' : 'Schlüssel eingeben'),
          h('input', { type: 'password', id: 'schluessel', autocomplete: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', disabled: !!busy, onkeydown: (e) => { if (e.key === 'Enter') saveSchluessel(); } })),
        h('p', { class: 'dim' }, 'Den Schlüssel legst du in der ', h('a', { href: 'https://platform.claude.com', target: '_blank', rel: 'noopener noreferrer' }, 'Anthropic Console'), ORT === 'onedrive' ? ' an. Er wird in deinem OneDrive gespeichert und danach nirgends mehr angezeigt. Die Kosten laufen über dein Anthropic-Konto.' : ' an. Er wird auf diesem Rechner gespeichert und danach nirgends mehr angezeigt.'),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: saveSchluessel }, 'Prüfen und speichern'),
          s.quelle === 'app' ? h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: deleteSchluessel }, 'Schlüssel entfernen') : null),
      ] : h('p', { class: 'notice' }, 'Ändern geht nur direkt auf dem Rechner, auf dem die App läuft. Öffne dort http://localhost:8091/#einstellungen im Browser. So kann niemand sonst im Netz den Schlüssel austauschen oder mitlesen.')) : null,
    h('div', { class: 'card' }, h('h2', null, 'Gründlichkeit'),
      h('p', { class: 'small' }, 'Wie lange Claude nachdenkt, bevor es Posts schreibt oder überarbeitet. Mehr Gründlichkeit kostet mehr.'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Gründlichkeit' }, L.GRUENDLICHKEIT.map((g) =>
        h('button', { class: 'chip', type: 'button', disabled: !!busy, 'aria-pressed': String(g === state.gruendlichkeit), onclick: () => saveGruendlichkeit(g) }, g + (g === L.GRUENDLICHKEIT[0] ? ' (Standard)' : '')))),
      h('p', { class: 'dim' }, 'Gilt für alle Geräte. Rückfragen und Themensuche sind davon nicht betroffen.')),
    versionBlock(),
    statusBlock());
}
function render() {
  $menu.replaceChildren(...VIEWS.map(([id, label]) => h('button', { type: 'button', 'aria-current': state.view === id ? 'page' : null, onclick: () => go(id) }, label)));
  $storage.textContent = L.speicherHinweis(store.remote ? ORT || 'claude' : 'browser');
  const view = { neu: viewNeu, themen: viewThemen, entwuerfe: viewEntwuerfe, profil: viewProfil, einstellungen: viewEinstellungen }[state.view] || viewNeu;
  $main.replaceChildren(view());
  redrawBild();
}

// ---------- Start ----------
function start(saved) {
  loadLocal();
  if (saved && typeof saved === 'object') {
    for (const k of ['view', 'step', 'f', 'fragen', 'antworten', 'result', 'v', 'meinung']) if (saved[k] !== undefined) state[k] = saved[k];
    if (saved.profil) { state.profil = saved.profil; dirty.profil = true; }
    if (typeof saved.stil === 'string') { state.stil = saved.stil; dirty.stil = true; }
  }
  const fromHash = location.hash.slice(1);
  if (VIEWS.some(([id]) => id === fromHash)) state.view = fromHash;
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.some(([id]) => id === v) && v !== state.view) { state.view = v; render(); } });
  render();
  initStore();
  // Im OneDrive kostet jedes Auffrischen viele Anfragen, darum dort nicht bei jedem Fokuswechsel
  if (SERVER) { ladeEinstellungen(); if (SERVER.version) ladeVersion(); if (ORT !== 'onedrive') addEventListener('focus', frischeAuf); }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify({ view: state.view, step: state.step, f: state.f, fragen: state.fragen, antworten: state.antworten, result: state.result, v: state.v, meinung: state.meinung, profil: dirty.profil ? state.profil : undefined, stil: dirty.stil ? state.stil : undefined })));
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
