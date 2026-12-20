// Oberfläche des Prototyps. Alle Texte der KI und aus dem Netz werden nur als Text eingesetzt, nie als HTML.
import * as L from './logic.js';

const MODEL = 'claude-fable-5-2';
const VIEWS = [['neu', 'Neuer Post'], ['themen', 'Aktuelle Themen'], ['entwuerfe', 'Meine Entwürfe'], ['kalender', 'Kalender'], ['kommentare', 'Kommentare'], ['profil', 'Firmenprofil']];
// Nur beim Betrieb auf dem eigenen Server vorhanden, in Claude braucht es keinen Schlüssel
const SERVER = (window.claude && window.claude.einstellungen) || null;
// Wo die Daten liegen: 'onedrive' (SharePoint-App), 'server' (Docker), sonst Claude oder Browser
const ORT = (window.claude && window.claude.ort) || (SERVER ? 'server' : null);
if (ORT === 'onedrive') document.body.classList.add('eingebettet');
VIEWS.push(['einstellungen', 'Einstellungen']);
const WUENSCHE = ['Kürzer', 'Lustiger', 'Fachlicher', 'Natürlicher', 'Neu schreiben'];

const state = {
  view: 'neu', step: 1,
  f: { stich: '', ton: 'Fachlich', laenge: 'Mittel', branche: L.BRANCHEN[0], art: 'Stichworte', notiz: '', serie: '', ziel: L.ZIELE[0], angebot: '' },
  k: { kommentar: '', postId: '', post: '', ergebnis: null }, ergebnisOffen: null,
  fragen: [], antworten: ['', '', ''],
  result: null, v: 0,
  themen: null, themenStand: '', themenOhneSuche: false, meinung: {}, gebiet: 'Alles', gebietEigen: '', themenFokus: '',
  profil: { was: '', wen: '', tabu: '' }, stil: '',
  e: L.normEinstellungen(null), fGeaendert: false,
  drafts: [],
  schluessel: null,
  gruendlichkeit: L.GRUENDLICHKEIT[0],
  version: null,
  verbrauch: null, pin: null, gesperrt: false, sicherung: null, unlesbar: 0,
  offen: { vorgaben: true }, // aufgeklappte Abschnitte der Einstellungen
};
let busy = null;      // Text der laufenden Arbeit oder null
let err = null;       // Fehlermeldung oder null
let hint = null;      // kurze Bestätigung
const dirty = { profil: false, stil: false, e: false };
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
function today() { return L.lokalerTag(); }
function fail(e) {
  const code = e && e.code;
  if (code === 'not_granted') return 'Claude ist für diese Seite nicht freigegeben. Erlaube den Zugriff, wenn die Seite danach fragt, und versuche es noch einmal.';
  if (code === 'rate_limited') return 'Dein Claude-Limit ist gerade erreicht. Versuche es in ein paar Minuten noch einmal.';
  // Die PIN-Seite erklärt selbst, was zu tun ist. Eine Warnung gibt es erst nach einem falschen Versuch.
  if (code === 'pin_noetig') { state.gesperrt = true; return null; }
  if (code === 'pin_fehlt') { state.gesperrt = true; return e.message; }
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
async function askRoh(prompt, extra) {
  const s = await needSample();
  return s(prompt, Object.assign({ model: MODEL, modelTier: L.modelTierFuer(state.gruendlichkeit), cache: false }, extra || {}));
}
async function askJson(prompt, extra) {
  return L.ohneEszett(L.extractJson((await askRoh(prompt, extra)).text));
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
  state.e = L.normEinstellungen(local.get('einstellungen', null));
  state.drafts = local.get('drafts', []);
  const t = local.get('themen', null);
  if (t && Array.isArray(t.themen)) { state.themen = t.themen; state.themenStand = t.stand || ''; state.themenOhneSuche = !!t.ohneSuche; state.themenFokus = t.fokus || ''; }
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
  const [p, e, d, ein, k] = await Promise.all([db.doc('firma/profil').get(), db.doc('data/users/' + store.uid + '/einstellungen').get(), db.collection(draftsPath()).get(), db.doc('firma/einstellungen').get(), db.doc('einstellungen/ki').get()]);
  if (!dirty.e) {
    // Einmalig: Einstellungen, die bisher nur in diesem Browser lagen, auf den Server heben
    if (!ein.exists && local.get('einstellungen', null)) await db.doc('firma/einstellungen').set(state.e);
    else if (ein.exists) state.e = L.normEinstellungen(ein.data());
    local.set('einstellungen', state.e); wendeVorgabenAn();
  }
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
  state.unlesbar = d.uebersprungen || 0;
  state.drafts = L.offenesErgebnisAbgleichen(d.docs.map((x) => x.data()).sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt))), state.result);
  local.set('drafts', state.drafts.slice(0, 50));
}
// Die Vorgaben für Ton, Länge und Branche gelten, bis jemand im Formular selbst etwas wählt
function wendeVorgabenAn() {
  if (state.fGeaendert) return;
  Object.assign(state.f, { ton: state.e.ton, laenge: state.e.laenge, branche: state.e.branche });
}
async function saveEinstellungen() {
  err = null; state.e = L.normEinstellungen(state.e);
  if (SERVER) {
    try { await store.db.doc('firma/einstellungen').set(state.e); }
    catch { hint = null; err = 'Der Server ist nicht erreichbar. Die Einstellungen sind noch nicht gespeichert, versuche es noch einmal.'; render(); return; }
  }
  local.set('einstellungen', state.e);
  dirty.e = false; state.fGeaendert = false; wendeVorgabenAn();
  hint = SERVER ? 'Einstellungen gespeichert. Sie gelten ab dem nächsten Post, auf allen Geräten.' : 'Einstellungen in diesem Browser gespeichert. Sie gelten ab dem nächsten Post.';
  render();
}
// Holt Änderungen anderer Geräte, aber nie, während jemand schreibt oder Claude arbeitet
async function frischeAuf() {
  if (!SERVER || !store.db || busy) return;
  try { await ladeVomServer(); store.remote = true; } catch { return; }
  const tippt = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  const feld = document.getElementById('schluessel');
  if (!busy && !tippt && !(feld && feld.value) && ['entwuerfe', 'kalender', 'profil', 'einstellungen'].includes(state.view)) render();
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
  if (view === 'einstellungen' && SERVER) { if (SERVER.version) ladeVersion(); if (SERVER.verbrauch) ladeVerbrauch(); }
  if (['entwuerfe', 'kalender', 'kommentare', 'profil', 'einstellungen'].includes(view)) frischeAuf();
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
  const f = state.f;
  const notiz = !thema && f.art !== 'Stichworte' ? L.clip(f.notiz) : '';
  if (!thema && f.art !== 'Stichworte' && !notiz) { err = 'Füg zuerst das Ticket oder die Notiz ein.'; render(); return; }
  const serie = !thema && L.serienListe(state.e.serien).includes(f.serie) ? { name: f.serie, nr: L.naechsteFolge(state.drafts, f.serie) } : null;
  const angebote = L.angebotListe(state.e.angebote);
  const angebot = !thema && f.ziel === 'Anfragen gewinnen' ? (angebote.includes(f.angebot) ? f.angebot : angebote[0] || '') : '';
  const label = thema ? 'Claude schreibt drei Varianten zum Thema' : notiz ? 'Claude macht aus der Notiz drei Varianten' : 'Claude schreibt drei Varianten';
  run(label, async () => {
    const value = await askJson(L.buildPostPrompt({
      stichworte: f.stich, ton: f.ton, laenge: f.laenge, branche: f.branche,
      profil: state.profil, stil: state.stil,
      antworten: notiz ? [] : state.fragen.map((frage, i) => ({ frage, antwort: state.antworten[i] })),
      thema: thema || null, meinung: thema ? state.meinung[thema.titel] : '', einstellungen: state.e,
      notiz, serie, beispiele: L.besteBeispiele(state.drafts, 2), ziel: angebot ? f.ziel : '', angebot,
    }));
    const parsed = L.parseVariants(value);
    for (const v of parsed.varianten) v.text = L.abschluss(v.text, state.e);
    state.result = {
      id: newId(), erstellt: new Date().toISOString(),
      titel: thema ? thema.titel : (notiz ? parsed.varianten[0].bildzeile : L.clip(f.stich)).slice(0, 80), ton: f.ton,
      varianten: parsed.varianten, pruefen: parsed.pruefen,
      quelle: thema && thema.quelle_url ? { titel: thema.quelle_titel || thema.quelle_url, url: thema.quelle_url } : null,
      ausThema: !!thema, ausNotiz: !!notiz, serie, angebot,
    };
    state.v = 0; state.step = 3; state.view = 'neu';
    await saveDraft(state.result);
  });
}
function refine(wunsch) {
  const r = state.result; if (!r) return;
  run('Claude überarbeitet den Post: ' + wunsch.split(':')[0], async () => {
    const s = await needSample();
    const target = document.getElementById('post');
    const res = await s(L.buildRefinePrompt({ text: r.varianten[state.v].text, wunsch, profil: state.profil, einstellungen: state.e }),
      { model: MODEL, modelTier: L.modelTierFuer(state.gruendlichkeit), cache: false, onText: ({ text }) => { const el = document.getElementById('post') || target; if (el && text) el.textContent = L.ohneEszett(text); } });
    const text = L.ohneEszett(String(res.text || '')).trim();
    if (!text) throw new Error('Claude hat keinen Text geliefert. Versuche es noch einmal.');
    // Der Einstieg kann sich geändert haben: eine alte Bewertung und alte Folien passen nicht mehr
    Object.assign(r.varianten[state.v], { text: L.abschluss(text, state.e), hook: null, folien: null });
    await saveDraft(r);
  });
}
function hookCheck() {
  const r = state.result; if (!r) return;
  const v = r.varianten[state.v];
  run('Claude prüft den ersten Satz', async () => {
    v.hook = L.parseHook(await askJson(L.buildHookPrompt({ text: v.text, profil: state.profil, einstellungen: state.e, vorher: v.hook && v.hook.vorher }), { modelTier: 'default' }));
    await saveDraft(r);
  });
}
function nimmHook(vorschlag) {
  const r = state.result; const v = r.varianten[state.v];
  v.hook = L.nachHookWechsel(v.hook, vorschlag, L.hookVon(v.text)); v.text = L.mitNeuemHook(v.text, vorschlag);
  hint = 'Neuer Einstieg übernommen' + (v.hook ? ', der Post steht jetzt bei ' + v.hook.note + ' von 10' : '') + '. Lies den Übergang zum zweiten Satz einmal gegen.';
  saveDraft(r); render();
}
function karussell() {
  const r = state.result; if (!r) return;
  const v = r.varianten[state.v];
  run('Claude verteilt den Post auf Folien', async () => {
    v.folien = L.parseSlides(await askJson(L.buildCarouselPrompt({ text: v.text, einstellungen: state.e }), { modelTier: 'default' }));
    await saveDraft(r);
  });
}
const fokusJetzt = () => L.normFokus(state.gebiet === 'Eigenes' ? state.gebietEigen : state.gebiet);
function findTopics() {
  const fokus = fokusJetzt();
  if (state.gebiet === 'Eigenes' && !fokus) { err = 'Schreib ein Thema ins Feld, zum Beispiel «Backup» oder «Windows 11».'; renderStatus(); return; }
  run('Claude sucht aktuelle Themen im Netz. Das dauert bis zu einer Minute', async () => {
    const s = await needSample();
    let canSearch = false;
    try { canSearch = !!(await s.limits()).webSearch; } catch { canSearch = false; }
    const res = await askRoh(L.buildTopicsPrompt({ branche: state.f.branche, heute: today(), fokus }), canSearch ? { webSearch: true, modelTier: 'default' } : { modelTier: 'default' });
    // Liefert die Laufzeit die Adressen der Suchtreffer mit, bleiben nur Themen mit belegtem Link
    state.themen = L.parseTopics(L.ohneEszett(L.extractJson(res.text)), canSearch && Array.isArray(res.quellen) ? res.quellen : undefined);
    state.themenStand = today(); state.themenOhneSuche = !canSearch; state.themenFokus = fokus;
    local.set('themen', { themen: state.themen, stand: state.themenStand, ohneSuche: state.themenOhneSuche, fokus });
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
const BILD = { size: 1200, pad: 96 };
const SCHRIFTEN = { 'Schibsted Grotesk': '"Schibsted Grotesk", system-ui, sans-serif', Serif: 'Georgia, "Times New Roman", serif', Mono: 'ui-monospace, Consolas, "Courier New", monospace' };
// Farben, Schrift und Logo-Platz aus den Einstellungen. Die Vorgabe ist der flexunite-Look.
function vorlage() {
  const e = state.e;
  return { bg: e.bildGrund, green: e.bildAkzent, white: L.schriftfarbeAuf(e.bildGrund), font: SCHRIFTEN[e.bildSchrift] || SCHRIFTEN['Schibsted Grotesk'],
    unten: e.bildLogo.startsWith('unten'), rechts: e.bildLogo.endsWith('rechts') };
}
function grund(ctx, V, W, H, mx, my) {
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
  ctx.fillStyle = V.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * mx, H * my, 0, W * mx, H * my, W * 0.75);
  g.addColorStop(0, V.green + '24'); g.addColorStop(1, V.green + '00');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawX(ctx, x, y, s, V) { // das Knoten-X aus dem Logo, s = Kantenlänge
  const u = s / 40;
  ctx.strokeStyle = V.green; ctx.fillStyle = V.green; ctx.lineWidth = 4.5 * u;
  ctx.beginPath(); ctx.moveTo(x + 7 * u, y + 9 * u); ctx.lineTo(x + 27 * u, y + 30 * u);
  ctx.moveTo(x + 34 * u, y + 5 * u); ctx.lineTo(x + 7 * u, y + 34 * u); ctx.stroke();
  for (const [rx, ry] of [[2, 4], [29, 0], [2, 29], [22, 25]]) ctx.fillRect(x + rx * u, y + ry * u, 10 * u, 10 * u);
}
// Wortmarke: fle + X + unite, y = Grundlinie. Mit rechts = true endet sie bei x. Die Wortmarke bleibt immer in ihrer eigenen Schrift.
function drawLogo(ctx, x, y, size, V, rechts) {
  ctx.font = '800 ' + size + 'px ' + SCHRIFTEN['Schibsted Grotesk']; ctx.fillStyle = V.white; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const w1 = ctx.measureText('fle').width; const xs = size * 1.05;
  if (rechts) x -= w1 + xs + size * 0.04 + ctx.measureText('unite').width;
  ctx.fillText('fle', x, y);
  drawX(ctx, x + w1 + size * 0.03, y - xs * 0.86, xs, V);
  ctx.fillStyle = V.white; ctx.fillText('unite', x + w1 + xs + size * 0.04, y);
}
// Serienname und Folge über der Schlagzeile, in jeder Folge an derselben Stelle
function serienZeile(ctx, V, serie, x, y, size) {
  ctx.fillStyle = V.green; ctx.fillRect(x, y - size * 0.72, size * 0.72, size * 0.72);
  ctx.font = '700 ' + size + 'px ' + V.font; ctx.textBaseline = 'alphabetic';
  ctx.fillText(serie.name + ', Folge ' + serie.nr, x + size * 1.15, y);
}
async function drawBild(canvas, zeile, serie) {
  const S = BILD.size, P = BILD.pad; canvas.width = S; canvas.height = S; const V = vorlage();
  try { await Promise.all([document.fonts.load('900 96px "Schibsted Grotesk"'), document.fonts.load('800 56px "Schibsted Grotesk"')]); } catch { /* Ersatzschrift */ }
  const ctx = canvas.getContext('2d');
  grund(ctx, V, S, S, 0.55, 0.5);
  drawLogo(ctx, V.rechts ? S - P : P, V.unten ? S - P : P + 50, 60, V, V.rechts);
  // Schlagzeile: grösste Schrift, mit der sie in höchstens sechs Zeilen passt
  let size = 112, lines = [];
  for (; size >= 56; size -= 8) {
    ctx.font = '900 ' + size + 'px ' + V.font;
    lines = L.wrapText(zeile, S - 2 * P, (t) => ctx.measureText(t).width);
    if (lines.length <= 6 && lines.every((t) => ctx.measureText(t).width <= S - 2 * P)) break;
  }
  const lh = size * 1.12; const blockH = lines.length * lh;
  let y = Math.max(P + (V.unten ? 90 : 170), (S - blockH) / 2 + size * 0.2 - (V.unten ? 40 : 0));
  if (serie) serienZeile(ctx, V, serie, P, y - 34, 34);
  ctx.fillStyle = V.white; ctx.textBaseline = 'alphabetic'; ctx.font = '900 ' + size + 'px ' + V.font;
  for (const t of lines.slice(0, 7)) { ctx.fillText(t, P, y + size * 0.8); y += lh; }
  // Knotenlinie, das Motiv aus dem Logo: gegenüber vom Logo
  const by = V.unten ? P - 14 : S - P - 14; ctx.fillStyle = V.green; ctx.fillRect(P, by, 28, 28);
  ctx.fillRect(P + 28, by + 11, S - 2 * P - 56, 6); ctx.fillRect(S - P - 28, by, 28, 28);
}
// ---------- Karussell: Folien im Hochformat 4:5 ----------
const FOLIE = { w: 1080, h: 1350, pad: 88 };
async function drawFolie(canvas, folie, i, n) {
  const { w: W, h: H, pad: P } = FOLIE; canvas.width = W; canvas.height = H; const V = vorlage();
  try { await Promise.all(['900 96px', '800 48px', '500 44px'].map((f) => document.fonts.load(f + ' "Schibsted Grotesk"'))); } catch { /* Ersatzschrift */ }
  const ctx = canvas.getContext('2d'); const breit = W - 2 * P; const erste = i === 0;
  grund(ctx, V, W, H, 0.6, 0.42);
  drawLogo(ctx, V.rechts ? W - P : P, P + 40, 46, V, V.rechts);
  ctx.font = '600 34px ' + V.font; ctx.fillStyle = V.white; ctx.globalAlpha = 0.55; ctx.textAlign = V.rechts ? 'left' : 'right';
  ctx.fillText((i + 1) + ' / ' + n, V.rechts ? P : W - P, P + 40); ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  // Titel: so gross, wie er in fünf Zeilen passt
  let size = erste ? 124 : 88, titel = [];
  for (; size >= 52; size -= 6) {
    ctx.font = '900 ' + size + 'px ' + V.font;
    titel = L.wrapText(folie.titel, breit, (t) => ctx.measureText(t).width);
    if (titel.length <= 5 && titel.every((t) => ctx.measureText(t).width <= breit)) break;
  }
  ctx.font = '500 44px ' + V.font;
  const text = L.wrapText(folie.text, breit, (t) => ctx.measureText(t).width).slice(0, 9);
  const hoehe = titel.length * size * 1.1 + (text.length ? 44 + text.length * 62 : 0);
  let y = Math.max(P + 150, erste ? (H - hoehe) / 2 - 20 : P + 210);
  if (!erste) { ctx.fillStyle = V.green; ctx.fillRect(P, y - 56, 28, 28); }
  else if (state.result && state.result.serie) serienZeile(ctx, V, state.result.serie, P, y - 40, 32);
  ctx.fillStyle = V.white; ctx.font = '900 ' + size + 'px ' + V.font;
  for (const t of titel) { ctx.fillText(t, P, y + size * 0.82); y += size * 1.1; }
  y += 44; ctx.font = '500 44px ' + V.font; ctx.globalAlpha = 0.8;
  for (const t of text) { ctx.fillText(t, P, y + 36); y += 62; }
  ctx.globalAlpha = 1;
  // Knotenlinie unten: ein Knoten je Folie, gefüllt bis zur aktuellen
  const by = H - P - 14; const schritt = n > 1 ? (breit - 28) / (n - 1) : 0;
  ctx.fillStyle = V.white; ctx.globalAlpha = 0.18; ctx.fillRect(P + 14, by + 11, breit - 28, 6); ctx.globalAlpha = 1;
  ctx.fillStyle = V.green; ctx.fillRect(P + 14, by + 11, schritt * i, 6);
  for (let k = 0; k < n; k++) {
    const x = P + schritt * k;
    ctx.fillStyle = k <= i ? V.green : V.bg; ctx.fillRect(x, by, 28, 28);
    if (k > i) { ctx.strokeStyle = V.white; ctx.globalAlpha = 0.35; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, by + 1.5, 25, 25); ctx.globalAlpha = 1; }
  }
  if (i === n - 1 && state.e.signatur) {
    ctx.font = '700 38px ' + V.font; ctx.fillStyle = V.green;
    ctx.fillText(L.wrapText(state.e.signatur, breit, (t) => ctx.measureText(t).width)[0] || '', P, by - 44);
  }
}
function redrawFolien() {
  const r = state.result; const folien = r && r.varianten[state.v] && r.varianten[state.v].folien;
  if (!folien) return;
  folien.forEach((f, i) => { const c = document.getElementById('folie' + i); if (c) drawFolie(c, f, i, folien.length); });
}
async function savePdf() {
  const folien = state.result.varianten[state.v].folien;
  try {
    const seiten = [];
    for (let i = 0; i < folien.length; i++) {
      const c = document.createElement('canvas');
      await drawFolie(c, folien[i], i, folien.length);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
      seiten.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), breite: FOLIE.w, hoehe: FOLIE.h });
    }
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl) throw new Error('nicht verfügbar');
    await dl.save({ filename: 'linkedin-karussell.pdf', data: new Blob([L.baueBilderPdf(seiten)], { type: 'application/pdf' }) });
    hint = 'PDF gespeichert. Wähl in LinkedIn beim Post «Dokument hinzufügen» und lade es hoch.';
  } catch { hint = null; err = 'Das PDF liess sich hier nicht speichern. Versuche es in einem anderen Browser.'; }
  renderStatus();
}
function redrawBild() {
  const c = document.getElementById('bild'); const r = state.result;
  if (c && r) drawBild(c, r.varianten[state.v].bildzeile || '', r.serie);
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
    chips('Ton', L.TOENE, state.f.ton, (o) => { state.f.ton = o; state.fGeaendert = true; }),
    chips('Länge', L.LAENGEN, state.f.laenge, (o) => { state.f.laenge = o; state.fGeaendert = true; }));
}
function steps() {
  return h('ol', { class: 'steps', 'aria-label': 'Schritte' }, ['Stichworte', 'Rückfragen', 'Varianten'].map((l, i) =>
    h('li', { class: (i < state.step ? 'done ' : '') + (i < state.step - 1 ? 'passed' : ''), 'aria-current': i === state.step - 1 ? 'step' : null }, l)));
}
const GRUNDLAGEN = ['Stichworte', 'Ticket oder Notiz'];
function auswahl(id, label, werte, aktuell, pick, leer, namen) {
  return h('div', { class: 'field', style: 'min-width: 220px; max-width: 420px' }, h('label', { for: id }, label),
    h('select', { id, onchange: (e) => { pick(e.target.value); render(); } }, werte.map((w) => h('option', { value: w, selected: w === aktuell }, w ? (namen && namen[w]) || w : leer))));
}
function kontaktHinweis() {
  const e = state.e;
  if (e.kontaktweg === 'Kommentar-Stichwort') return 'Der Post endet mit dem Aufruf, «' + L.kontaktStichwort(e) + '» in die Kommentare zu schreiben. Jeder Kommentar bringt dem Post mehr Reichweite.';
  if (e.kontaktweg === 'Direktnachricht') return 'Der Post endet mit dem Aufruf, dir eine Direktnachricht zu schreiben.';
  return e.kontaktAdresse ? 'Der Post endet mit: ' + e.kontaktAdresse : 'In den Einstellungen fehlt noch die Adresse für «' + e.kontaktweg + '». Bis dahin nimmt die App das Kommentar-Stichwort.';
}
async function kopiere(text, meldung) {
  try { await navigator.clipboard.writeText(text); err = null; hint = meldung; } catch { hint = null; err = 'Kopieren ging hier nicht. Markiere den Text und kopiere ihn von Hand.'; }
  renderStatus();
}
// Der Text liegt zusätzlich in der Zwischenablage, falls LinkedIn das Fenster leer öffnet
function inLinkedin(v) {
  window.open(L.linkedinUrl(v.text), '_blank', 'noopener');
  kopiere(v.text, 'LinkedIn ist in einem neuen Tab offen. Ist das Beitragsfenster leer, füg den Text mit Strg+V ein, er liegt in der Zwischenablage.');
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
  const f = state.f; const notizModus = f.art !== 'Stichworte';
  const serien = L.serienListe(state.e.serien); const angebote = L.angebotListe(state.e.angebote);
  return h('div', { class: 'col' }, notizModus ? null : steps(),
    h('div', null, h('h1', null, 'Worüber willst du posten?'), h('p', { class: 'lead' }, notizModus ? 'Aus einem gelösten Ticket wird eine Geschichte, von der andere etwas haben.' : 'Zwei, drei Stichworte reichen. Den Rest fragt dich das Tool.')),
    h('div', { class: 'neu' }, h('div', { class: 'neu-haupt' },
    h('div', { class: 'panel' },
      chips('Grundlage', GRUNDLAGEN, f.art, (o) => { f.art = o; }),
      notizModus
        ? [area('notiz', 'Ticket, Störungsnotiz oder Changelog', f.notiz, 7, (v) => { f.notiz = v; }, 'Einfach einfügen, so wie es im Ticketsystem steht'),
          h('p', { class: 'dim' }, 'Claude macht daraus eine Geschichte ohne Kundennamen, Rechnernamen und Ticketnummern. Die App warnt, falls doch etwas durchrutscht.')]
        : area('stich', 'Deine Stichworte', f.stich, 3, (v) => { f.stich = v; }, 'z. B. Citrix-Migration am Wochenende, Montag lief alles'),
      h('div', { class: 'trenner' }),
      tonUndLaenge(),
      h('div', { class: 'split' },
        chips('Ziel', L.ZIELE, f.ziel, (o) => { f.ziel = o; }),
        serien.length ? auswahl('serie', 'Serie', ['', ...serien], f.serie, (v) => { f.serie = v; }, 'Keine Serie') : null),
      f.ziel === 'Anfragen gewinnen' ? (angebote.length
        ? [auswahl('angebot', 'Was bietest du an?', angebote, angebote.includes(f.angebot) ? f.angebot : angebote[0], (v) => { f.angebot = v; }),
          h('p', { class: 'dim' }, kontaktHinweis())]
        : h('div', { class: 'notice' }, 'Damit ein Post Anfragen bringt, braucht er ein echtes Angebot, zum Beispiel eine Checkliste oder einen Kurz-Check. Die App erfindet keines. ',
            h('button', { class: 'linkknopf', type: 'button', onclick: () => go('einstellungen') }, 'Angebote in den Einstellungen hinterlegen'))) : null,
      h('div', { class: 'field', style: 'max-width: 320px' }, h('label', { for: 'branche' }, 'Branche'),
        h('select', { id: 'branche' }, L.BRANCHEN.map((b) => h('option', null, b)), ['Handwerk', 'Beratung', 'Industrie'].map((b) => h('option', { disabled: true }, b + ' (kommt später)'))))),
    statusBlock(),
    h('div', { class: 'row' },
      notizModus ? h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: () => writePost(null) }, 'Drei Varianten schreiben')
        : h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: askQuestions }, 'Weiter zu den Rückfragen'),
      h('button', { class: 'btn', type: 'button', onclick: () => go('themen') }, 'Keine Idee? Aktuelle Themen ansehen'))),
    neuSeite(notizModus)));
}
function neuSeite(notizModus) {
  const zuletzt = state.drafts.slice(0, 4);
  return h('aside', { class: 'neu-seite', 'aria-label': 'Hilfe und letzte Entwürfe' },
    notizModus ? null : h('div', { class: 'card' }, h('h2', null, 'Gute Stichworte'),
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
  const gesperrt = L.findeVerbotene(v.text, state.e.verboten);
  const muster = L.findeKiMuster(v.text);
  const vertraulich = L.vertraulichHinweis(L.findeVertrauliches(v.text, L.firmenAngaben(state.e)), r.ausNotiz);
  return h('div', { class: 'col' }, r.ausThema || r.ausNotiz ? null : steps(),
    h('div', null, h('h1', null, 'Dein Post in drei Varianten'), h('p', { class: 'lead' }, 'Jede Variante beginnt anders. Der erste Satz entscheidet, ob jemand weiterliest.')),
    h('div', { class: 'chips', role: 'group', 'aria-label': 'Variante' }, r.varianten.map((x, i) =>
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(i === state.v), disabled: !!busy, onclick: () => { state.v = i; hint = null; render(); } }, x.titel))),
    h('div', { class: 'result' },
      h('div', { class: 'left' },
        h('div', { class: 'preview' },
          h('div', { class: 'who' }, h('div', { class: 'avatar', 'aria-hidden': 'true' }, 'in'), h('div', null, h('strong', null, 'Vorschau'), h('small', null, 'So erscheint der Text auf LinkedIn'))),
          h('p', { class: 'post', id: 'post' }, v.text)),
        v.hook ? hookKarte(v) : null,
        h('div', { class: 'card' }, h('h2', null, 'Bild zum Post'),
          h('p', { class: 'small' }, 'Mit Logo und Farben von flexunite. Lade es herunter und häng es in LinkedIn an den Post an.'),
          h('canvas', { id: 'bild', class: 'bild', width: '1200', height: '1200', role: 'img', 'aria-label': 'Bild zum Post mit flexunite-Logo und der Schlagzeile' }),
          h('div', { class: 'field' }, h('label', { for: 'bildzeile' }, 'Schlagzeile auf dem Bild'),
            h('input', { type: 'text', id: 'bildzeile', value: v.bildzeile || '', maxlength: String(L.BILDZEILE_MAX), oninput: (e) => { v.bildzeile = L.ohneEszett(e.target.value); redrawBild(); }, onchange: () => saveDraft(r) })),
          h('button', { class: 'btn outline small', type: 'button', style: 'align-self: flex-start', onclick: saveBild }, 'Bild herunterladen')),
        v.folien ? karussellKarte(r, v) : null),
      h('div', { class: 'tools' },
        h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: (e) => copyPost(e.currentTarget) }, 'Text kopieren'),
        h('button', { class: 'btn outline', type: 'button', disabled: !!busy, onclick: () => inLinkedin(v) }, 'In LinkedIn öffnen'),
        h('p', { class: 'dim' }, 'Öffnet LinkedIn in einem neuen Tab mit deinem Text im Beitragsfenster. Dort hängst du das Bild an. Willst du noch nicht posten, schliess das Fenster mit dem X und wähl «Als Entwurf speichern». Die App veröffentlicht nichts selbst.'),
        h('div', { class: 'pair' }, WUENSCHE.map((w) => h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => refine(w) }, w))),
        h('button', { class: 'btn outline', type: 'button', disabled: !!busy, onclick: hookCheck }, v.hook ? 'Ersten Satz neu prüfen' : 'Ersten Satz prüfen'),
        h('button', { class: 'btn outline', type: 'button', disabled: !!busy, onclick: karussell }, v.folien ? 'Karussell neu erstellen' : 'Karussell-PDF erstellen'),
        statusBlock(),
        h('div', { class: 'card check' }, h('h2', null, 'Bitte vor dem Posten prüfen'),
          r.pruefen.length ? h('ul', null, r.pruefen.map((p) => h('li', null, p))) : h('p', { class: 'small' }, 'Claude hat nichts Auffälliges gefunden. Lies trotzdem einmal gegen.'),
          vertraulich ? h('p', { class: 'notice', role: 'alert' }, vertraulich) : null,
          gesperrt.length ? h('p', { class: 'notice' }, 'Im Text stehen Wörter, die ihr nicht verwenden wollt: ' + gesperrt.join(', ') + '.') : null,
          r.quelle ? h('p', { class: 'small' }, 'Quelle: ', h('a', { href: L.safeUrl(r.quelle.url), target: '_blank', rel: 'noopener noreferrer' }, r.quelle.titel)) : null),
        r.angebot ? h('div', { class: 'card' }, h('h2', null, 'Wenn sich jemand meldet'),
          h('p', { class: 'small' }, 'Dieser Post bietet an: «' + r.angebot + '». ' + (state.e.kontaktweg === 'Kommentar-Stichwort' ? 'Kommt ein Kommentar mit «' + L.kontaktStichwort(state.e) + '», schlägt dir der Kommentar-Helfer die Antwort und die Direktnachricht vor.' : 'Antworte am selben Tag, solange das Interesse frisch ist.')),
          h('button', { class: 'btn small', type: 'button', onclick: () => { state.k.postId = r.id; state.k.ergebnis = null; go('kommentare'); } }, 'Zum Kommentar-Helfer')) : null,
        h('div', { class: 'card' }, h('h2', null, 'Klingt das nach KI?'),
          muster.length ? [
            h('p', { class: 'small' }, 'An diesen Stellen erkennen Leser oft Maschinentext:'),
            h('ul', { class: 'funde' }, muster.map((m) => h('li', null, h('span', null, '«' + m.stelle + '»'), h('small', null, m.grund)))),
            h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => refine('Natürlicher: Schreib diese Stellen so um, wie ein Mensch sie sagen würde: ' + muster.map((m) => '«' + m.stelle + '»').join(', ')) }, 'Diese Stellen umschreiben'),
          ] : h('p', { class: 'small' }, 'Keine der typischen Muster gefunden: keine Gedankenstriche, Floskeln oder Emoji-Listen.'),
          h('p', { class: 'dim' }, 'Die Prüfung kennt nur bekannte Muster. Am natürlichsten wird der Text mit deiner Stilvorlage im Firmenprofil und eigenen Einzelheiten in den Rückfragen.')),
        h('p', { class: 'dim' }, 'Das Tool soll keine Zahlen, Kunden oder Zitate erfinden. Verlass dich trotzdem nicht blind darauf.'),
        h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: () => { state.step = 1; state.result = null; state.f.stich = ''; state.f.notiz = ''; state.fragen = []; render(); } }, 'Neuen Post beginnen'))));
}
function hookKarte(v) {
  const k = v.hook; const vor = L.bessereVorschlaege(k);
  return h('div', { class: 'card hook' },
    h('div', { class: 'note' },
      h('div', { class: 'zahl', role: 'img', 'aria-label': 'Note ' + k.note + ' von 10' }, String(k.note), h('span', null, ' / 10')),
      h('div', { class: 'knoten', 'aria-hidden': 'true' }, Array.from({ length: 10 }, (_, i) => h('span', { class: i < k.note ? 'an' : null }))),
      h('div', null, h('h2', null, 'Dein erster Satz'), h('p', { class: 'small' }, '«' + L.hookVon(v.text) + '»'))),
    k.urteil ? h('p', null, k.urteil) : null,
    k.uebernommen ? h('p', { class: 'small' }, 'Das ist die Note, die Claude diesem Einstieg vorab gegeben hat. «Ersten Satz neu prüfen» bewertet ihn frisch.') : null,
    vor.length ? h('p', { class: 'dim' }, k.uebernommen ? 'Diese Vorschläge lägen noch höher. Ein Klick ersetzt nur die erste Zeile, der Rest bleibt.' : 'Stärkere Einstiege mit der Note, die der Post damit bekäme. Ein Klick ersetzt nur die erste Zeile, der Rest bleibt.') : null,
    !vor.length && !k.uebernommen ? h('p', { class: 'small' }, 'Claude hat keinen Einstieg gefunden, der klar besser wäre. Der Satz kann so bleiben.') : null,
    vor.length ? h('ul', { class: 'vorschlaege' }, vor.map((s) => h('li', null,
      s.note === null ? null : h('span', { class: 'punkte' + (s.note > k.note ? ' mehr' : ''), role: 'img', 'aria-label': 'Note ' + s.note + ' von 10' + (s.note > k.note ? ', ' + (s.note - k.note) + ' mehr als jetzt' : '') },
        h('strong', null, String(s.note)), h('small', null, s.note > k.note ? '+' + (s.note - k.note) : s.note < k.note ? String(s.note - k.note) : '±0')),
      h('p', null, s.text),
      h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => nimmHook(s.text) }, 'Übernehmen')))) : null);
}
function karussellKarte(r, v) {
  const n = v.folien.length;
  return h('div', { class: 'card' }, h('h2', null, 'Karussell mit ' + n + ' Folien'),
    h('p', { class: 'small' }, 'Texte lassen sich hier noch anpassen. Das PDF lädst du in LinkedIn als Dokument zum Post hoch.'),
    h('div', { class: 'folien' }, v.folien.map((f, i) => h('div', { class: 'folie' },
      h('canvas', { id: 'folie' + i, width: '1080', height: '1350', role: 'img', 'aria-label': 'Folie ' + (i + 1) + ' von ' + n + ': ' + f.titel }),
      h('input', { type: 'text', 'aria-label': 'Titel der Folie ' + (i + 1), value: f.titel, maxlength: '70', oninput: (e) => { f.titel = L.ohneEszett(e.target.value); drawFolie(document.getElementById('folie' + i), f, i, n); }, onchange: () => saveDraft(r) }),
      h('textarea', { 'aria-label': 'Text der Folie ' + (i + 1), rows: '3', value: f.text, maxlength: '260', oninput: (e) => { f.text = L.ohneEszett(e.target.value); drawFolie(document.getElementById('folie' + i), f, i, n); }, onchange: () => saveDraft(r) })))),
    h('button', { class: 'btn primary small', type: 'button', style: 'align-self: flex-start', onclick: savePdf }, 'PDF herunterladen'));
}
function viewThemen() {
  const list = state.themen || [];
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Diese Woche aktuell'), h('p', { class: 'lead' }, 'Claude sucht im Netz nach frischen Themen für ' + state.f.branche + '. Zu jedem Thema schreibt es dir einen Entwurf, der zu deinem Firmenprofil passt.')),
    h('div', { class: 'panel' },
      chips('Suchgebiet', [...L.THEMENGEBIETE, 'Eigenes'], state.gebiet, (o) => { state.gebiet = o; }),
      state.gebiet === 'Eigenes' ? h('div', { class: 'field', style: 'max-width: 420px' }, h('label', { for: 'gebiet-eigen' }, 'Eigenes Thema'),
        h('input', { type: 'text', id: 'gebiet-eigen', value: state.gebietEigen, maxlength: String(L.FOKUS_MAX), placeholder: 'z. B. Backup, Windows 11, Intune', oninput: (e) => { state.gebietEigen = L.ohneEszett(e.target.value); } })) : null,
      h('p', { class: 'dim' }, state.gebiet === 'Alles' ? 'Claude sucht quer durch die Branche.' : 'Claude sucht nur Themen zu diesem Gebiet. Gibt es diese Woche wenig dazu, kommen weniger Themen.'),
      h('div', { class: 'trenner' }),
      tonUndLaenge()),
    h('div', { class: 'row' },
      h('button', { class: 'btn ' + (list.length ? '' : 'primary'), type: 'button', disabled: !!busy, onclick: findTopics }, list.length ? 'Neu suchen' : 'Aktuelle Themen suchen'),
      state.themenStand ? h('span', { class: 'dim' }, 'Stand: ' + state.themenStand + (list.length ? ', ' + (state.themenFokus ? 'Suchgebiet ' + state.themenFokus : 'alle Gebiete') : '')) : null),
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
// ---------- Entwürfe, Lernkurve, Kalender, Kommentare ----------
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const datumText = (d) => new Date(d + 'T12:00:00').toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });
function oeffne(d) { state.result = d; state.v = (d.ergebnis && d.varianten[d.ergebnis.variante]) ? d.ergebnis.variante : 0; state.step = 3; go('neu'); }
function saveErgebnis(d) {
  const zahl = (id) => Math.max(0, Math.round(Number(document.getElementById(id).value)) || 0);
  d.ergebnis = { variante: Number(document.getElementById('erg-v').value) || 0, reaktionen: zahl('erg-r'), kommentare: zahl('erg-k'), aufrufe: zahl('erg-a') };
  d.gepostet = true; state.ergebnisOffen = null;
  hint = 'Ergebnis gespeichert. Neue Posts orientieren sich an den Posts, die am besten gelaufen sind.';
  saveDraft(d); render();
}
function ergebnisForm(d) {
  const e = d.ergebnis || {};
  const feld = (id, label, wert) => h('div', { class: 'field' }, h('label', { for: id }, label), h('input', { type: 'number', id, min: '0', value: wert ? String(wert) : '', placeholder: '0' }));
  return h('div', { class: 'ergebnis' },
    h('div', { class: 'field' }, h('label', { for: 'erg-v' }, 'Gepostete Variante'),
      h('select', { id: 'erg-v' }, d.varianten.map((x, i) => h('option', { value: String(i), selected: i === (e.variante || 0) }, x.titel || 'Variante ' + (i + 1))))),
    h('div', { class: 'drei' }, feld('erg-r', 'Reaktionen', e.reaktionen), feld('erg-k', 'Kommentare', e.kommentare), feld('erg-a', 'Aufrufe', e.aufrufe)),
    h('div', { class: 'row' },
      h('button', { class: 'btn primary small', type: 'button', onclick: () => saveErgebnis(d) }, 'Ergebnis speichern'),
      h('button', { class: 'btn small', type: 'button', onclick: () => { state.ergebnisOffen = null; render(); } }, 'Abbrechen')));
}
function lernKarte() {
  const mit = state.drafts.filter((d) => L.wirkung(d.ergebnis) > 0).sort((a, b) => L.wirkung(b.ergebnis) - L.wirkung(a.ergebnis));
  if (!mit.length) return h('p', { class: 'dim' }, 'Trag bei geposteten Entwürfen ein, wie sie gelaufen sind. Die App schreibt neue Posts dann eher so wie deine stärksten.');
  return h('div', { class: 'card lern' }, h('h2', null, 'Die App lernt aus ' + mit.length + (mit.length === 1 ? ' Post' : ' Posts')),
    h('p', { class: 'small' }, 'Neue Posts orientieren sich in Länge, Aufbau und Einstieg an deinen stärksten. Ein Kommentar zählt dabei dreimal so viel wie eine Reaktion.'),
    h('ol', null, mit.slice(0, 3).map((d, i) => h('li', { class: i < 2 ? 'vorbild' : null }, h('strong', null, d.titel || 'Ohne Titel'), ' ', h('span', { class: 'dim' }, d.ergebnis.reaktionen + ' Reaktionen, ' + d.ergebnis.kommentare + ' Kommentare' + (i < 2 ? ', dient als Vorbild' : ''))))));
}
function viewEntwuerfe() {
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Meine Entwürfe'), h('p', { class: 'lead' }, ORT === 'server' ? 'Alles, was mit dieser App erzeugt wurde. Alle Geräte im Netz sehen dieselbe Liste.' : 'Alles, was du erzeugt hast. Nur du siehst diese Liste.')),
    state.drafts.length ? lernKarte() : null,
    state.unlesbar ? h('p', { class: 'notice' }, (state.unlesbar === 1 ? 'Ein Entwurf liess' : state.unlesbar + ' Entwürfe liessen') + ' sich im OneDrive nicht lesen und fehlt in der Liste. Versuche es später noch einmal. Bleibt es so, ist die Datei im App-Ordner beschädigt.') : null,
    statusBlock(),
    state.drafts.length ? h('div', { class: 'grid' }, state.drafts.map((d) => h('div', { class: 'card' },
      h('div', { class: 'rubrik' }, [String(d.erstellt || '').slice(0, 10), d.ton, d.serie ? d.serie.name + ' ' + d.serie.nr : null, d.gepostet ? 'gepostet' : d.geplant ? 'geplant für ' + datumText(d.geplant) : null].filter(Boolean).join(', ')),
      h('h2', null, d.titel || 'Ohne Titel'),
      h('p', { class: 'small' }, String((d.varianten && d.varianten[0] && d.varianten[0].text) || '').slice(0, 140) + ' …'),
      d.ergebnis && state.ergebnisOffen !== d.id ? h('p', { class: 'small' }, h('strong', null, d.ergebnis.reaktionen + ' Reaktionen, ' + d.ergebnis.kommentare + ' Kommentare'), d.ergebnis.aufrufe ? ', ' + d.ergebnis.aufrufe + ' Aufrufe' : '') : null,
      state.ergebnisOffen === d.id ? ergebnisForm(d) : h('div', { class: 'row' },
        h('button', { class: 'btn outline small', type: 'button', onclick: () => oeffne(d) }, 'Öffnen'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { state.ergebnisOffen = d.id; hint = null; render(); } }, d.ergebnis ? 'Ergebnis ändern' : 'Wie lief er?'),
        h('button', { class: 'btn small', type: 'button', onclick: () => deleteDraft(d.id) }, 'Löschen')))))
      : h('div', { class: 'card' }, h('p', { class: 'small' }, 'Noch keine Entwürfe. Dein erster Post ist drei Minuten entfernt.'),
          h('button', { class: 'btn primary', type: 'button', style: 'align-self: flex-start', onclick: () => go('neu') }, 'Neuen Post beginnen')));
}
// Erst beim Verlassen des Felds oder mit Enter planen, sonst plant schon die erste Ziffer des Jahres
function planeAusFeld(d, feld, heute) {
  if (!feld.value) return;
  const datum = L.gueltigerTermin(feld.value, heute);
  if (datum) plane(d, datum); else { err = 'Wähle ein Datum ab heute, höchstens zwei Jahre voraus.'; renderStatus(); }
}
function plane(d, datum) {
  if (datum) d.geplant = datum; else delete d.geplant;
  hint = datum ? '«' + (d.titel || 'Ohne Titel') + '» ist für ' + datumText(datum) + ' eingeplant.' : 'Termin entfernt.';
  saveDraft(d); render();
}
async function saveIcs() {
  const termine = state.drafts.filter((d) => d.geplant && !d.gepostet).map((d) => ({ id: d.id, datum: d.geplant, titel: d.titel || 'Ohne Titel' }));
  try {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl) throw new Error('nicht verfügbar');
    await dl.save({ filename: 'linkedin-posts.ics', data: new Blob([L.baueIcs(termine, new Date().toISOString())], { type: 'text/calendar' }) });
    err = null; hint = 'Kalenderdatei gespeichert. Öffne sie, dann trägt Outlook die Termine mit Erinnerung um 8 Uhr ein.';
  } catch { hint = null; err = 'Die Kalenderdatei liess sich hier nicht speichern.'; }
  renderStatus();
}
function viewKalender() {
  const heute = today(); const wochen = L.kalenderWochen(heute, 4);
  const offen = state.drafts.filter((d) => !d.gepostet);
  const geplant = offen.filter((d) => d.geplant).sort((a, b) => a.geplant.localeCompare(b.geplant));
  const ohne = offen.filter((d) => !d.geplant).slice(0, 12);
  const belegt = geplant.map((d) => d.geplant);
  const frei = L.naechsteTermine(heute, belegt, 1)[0];
  const faellig = geplant.filter((d) => d.geplant <= heute);
  return h('div', { class: 'col breit' },
    h('div', null, h('h1', null, 'Redaktionskalender'), h('p', { class: 'lead' }, 'Verteil deine Entwürfe auf die Wochen. Dienstag bis Donnerstag am Morgen lesen auf LinkedIn die meisten mit. Posten musst du selbst, die App erinnert dich.')),
    faellig.length ? h('div', { class: 'ok' }, 'Heute dran: ', faellig.map((d, i) => [i ? ', ' : '', h('button', { class: 'linkknopf', type: 'button', onclick: () => oeffne(d) }, d.titel || 'Ohne Titel')])) : null,
    statusBlock(),
    h('div', { class: 'kalender', role: 'table', 'aria-label': 'Die nächsten vier Wochen' },
      h('div', { class: 'woche kopf', role: 'row' }, TAGE.map((t, i) => h('div', { role: 'columnheader', class: i >= 1 && i <= 3 ? 'gut' : null }, t))),
      wochen.map((w) => h('div', { class: 'woche', role: 'row' }, w.map((tag) => h('div', { role: 'cell', class: 'tag' + (L.istGuterTag(tag) ? ' gut' : '') + (tag === heute ? ' heute' : '') + (tag < heute ? ' vorbei' : '') },
        h('span', { class: 'nr' }, String(Number(tag.slice(8))) + (tag.slice(8) === '01' || tag === wochen[0][0] ? '. ' + new Date(tag + 'T12:00:00').toLocaleDateString('de-CH', { month: 'short' }) : '')),
        geplant.filter((d) => d.geplant === tag).map((d) => h('button', { class: 'eintrag', type: 'button', title: d.titel || '', onclick: () => oeffne(d) }, h('span', null, d.titel || 'Ohne Titel')))))))),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', disabled: !geplant.length, onclick: saveIcs }, 'Erinnerungen für Outlook herunterladen'),
      h('span', { class: 'dim' }, geplant.length ? geplant.length + ' geplant' : 'Noch nichts geplant')),
    geplant.length ? h('div', { class: 'card' }, h('h2', null, 'Geplant'),
      h('ul', { class: 'plan' }, geplant.map((d) => h('li', null,
        h('span', { class: 'wann' }, datumText(d.geplant)), h('button', { class: 'linkknopf titel', type: 'button', onclick: () => oeffne(d) }, d.titel || 'Ohne Titel'),
        h('span', { class: 'row' },
          h('button', { class: 'btn small', type: 'button', onclick: () => { d.gepostet = true; hint = 'Als gepostet markiert. Trag später unter «Meine Entwürfe» ein, wie er lief.'; saveDraft(d); render(); } }, 'Ist gepostet'),
          h('button', { class: 'btn small', type: 'button', onclick: () => plane(d, null) }, 'Termin entfernen')))))) : null,
    h('div', { class: 'card' }, h('h2', null, 'Ohne Termin'),
      ohne.length ? h('ul', { class: 'plan' }, ohne.map((d) => h('li', null,
        h('button', { class: 'linkknopf titel', type: 'button', onclick: () => oeffne(d) }, d.titel || 'Ohne Titel'),
        h('span', { class: 'row' },
          h('button', { class: 'btn outline small', type: 'button', onclick: () => plane(d, L.naechsteTermine(heute, state.drafts.filter((x) => x.geplant && !x.gepostet).map((x) => x.geplant), 1)[0]) }, 'Auf ' + datumText(frei)),
          h('input', { type: 'date', 'aria-label': 'Anderer Tag für ' + (d.titel || 'Ohne Titel'), min: heute, onblur: (e) => planeAusFeld(d, e.target, heute), onkeydown: (e) => { if (e.key === 'Enter') planeAusFeld(d, e.target, heute); } })))))
        : h('p', { class: 'small' }, state.drafts.length ? 'Alle Entwürfe sind eingeplant oder gepostet.' : 'Noch keine Entwürfe. Schreib zuerst einen Post, dann lässt er sich hier einplanen.')));
}
function findeAntworten() {
  const k = state.k;
  if (!L.clip(k.kommentar)) { err = 'Füg zuerst den Kommentar ein.'; render(); return; }
  const d = state.drafts.find((x) => x.id === k.postId);
  const post = d ? (d.varianten[(d.ergebnis && d.ergebnis.variante) || 0] || d.varianten[0]).text : k.post;
  run('Claude überlegt sich drei Antworten', async () => {
    k.ergebnis = L.parseReplies(await askJson(L.buildReplyPrompt({ kommentar: k.kommentar, post, profil: state.profil, einstellungen: state.e, angebot: d ? d.angebot : '' }), { modelTier: 'default' }));
  });
}
function viewKommentare() {
  const k = state.k; const r = k.ergebnis;
  return h('div', { class: 'col breit' },
    h('div', null, h('h1', null, 'Kommentar-Helfer'), h('p', { class: 'lead' }, 'Kopier einen Kommentar unter deinem Post hier hinein. Du bekommst drei Antworten zur Auswahl. Die App liest und schreibt nichts auf LinkedIn.')),
    h('div', { class: 'panel zwei' },
      area('k-kommentar', 'Der Kommentar', k.kommentar, 3, (v) => { k.kommentar = v; }, 'z. B. Spannend! Wie habt ihr den Rückweg getestet?'),
      auswahl('k-post', 'Zu welchem Post?', ['', ...state.drafts.slice(0, 30).map((d) => d.id)], k.postId, (v) => { k.postId = v; }, 'Anderer Post, Text unten einfügen', Object.fromEntries(state.drafts.map((d) => [d.id, (d.titel || 'Ohne Titel').slice(0, 70)]))),
      k.postId ? null : area('k-post-text', 'Text deines Posts (freiwillig, macht die Antworten treffender)', k.post, 3, (v) => { k.post = v; })),
    statusBlock(),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: findeAntworten }, r ? 'Neue Antworten vorschlagen' : 'Antworten vorschlagen')),
    r ? h('div', { class: 'grid' }, r.antworten.map((a) => h('div', { class: 'card' },
      h('div', { class: 'rubrik' }, a.art), h('p', { class: 'post' }, a.text),
      h('button', { class: 'btn outline small', type: 'button', style: 'align-self: flex-start', onclick: () => kopiere(a.text, 'Antwort kopiert. Füg sie in LinkedIn unter dem Kommentar ein.') }, 'Kopieren')))) : null,
    r && r.nachricht ? h('div', { class: 'card hook' }, h('h2', null, 'Direktnachricht dazu'),
      h('p', { class: 'small' }, 'Der Kommentar enthält euer Stichwort. Schick der Person danach diese Nachricht und häng das Angebot an.'),
      h('p', { class: 'post' }, r.nachricht),
      h('button', { class: 'btn outline small', type: 'button', style: 'align-self: flex-start', onclick: () => kopiere(r.nachricht, 'Nachricht kopiert.') }, 'Kopieren')) : null);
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
function setze(feld, wert) { state.e[feld] = wert; dirty.e = true; }
function zeile(id, label, feld, placeholder, hilfe, max) {
  return h('div', { class: 'field' }, h('label', { for: id }, label),
    h('input', { type: 'text', id, value: state.e[feld], maxlength: max || '200', placeholder, oninput: (e) => setze(feld, e.target.value) }),
    hilfe ? h('p', { class: 'dim' }, hilfe) : null);
}
function schreibvorgaben() {
  const e = state.e;
  return h('div', { class: 'panel' },
    h('div', null, h('h2', null, 'Vorgaben für neue Posts'), h('p', { class: 'small' }, 'Damit startet das Formular. Beim einzelnen Post lässt sich beides weiter ändern.')),
    h('div', { class: 'split' },
      chips('Ton', L.TOENE, e.ton, (o) => setze('ton', o)),
      chips('Länge', L.LAENGEN, e.laenge, (o) => setze('laenge', o))),
    h('div', { class: 'trenner' }),
    h('div', null, h('h2', null, 'Emojis, Hashtags und Schlusszeile')),
    h('div', { class: 'split' },
      chips('Emojis', L.EMOJIS, e.emojis, (o) => setze('emojis', o)),
      chips('Hashtags pro Post', ['0', '1', '2', '3', '4', '5'], String(e.hashtagZahl), (o) => setze('hashtagZahl', Number(o)))),
    e.hashtagZahl > 0 ? zeile('e-fest', 'Feste Hashtags der Firma', 'hashtagsFest', 'z. B. flexunite ITBetrieb', 'Stehen in jedem Post und zählen zur Anzahl oben. Mit Leerzeichen trennen.') : null,
    zeile('e-signatur', 'Feste Schlusszeile', 'signatur', 'z. B. Mehr auf flexunite.ch', 'Steht als eigene Zeile am Ende jedes Posts, vor den Hashtags, und auf der letzten Karussell-Folie. Leer lassen für keine.'),
    h('div', { class: 'trenner' }),
    h('div', null, h('h2', null, 'Sprache und Wörter')),
    h('div', { class: 'split' },
      chips('Sprache der Posts', L.SPRACHEN, e.sprache, (o) => setze('sprache', o)),
      e.sprache === 'Englisch' ? null : chips('Anrede der Leser', L.ANREDEN, e.anrede, (o) => setze('anrede', o))),
    e.sprache === 'Beides' ? h('p', { class: 'dim' }, 'Jeder Post enthält zuerst den deutschen, dann den englischen Text. Er wird dadurch doppelt so lang.') : null,
    zeile('e-verboten', 'Verbotene Wörter', 'verboten', 'z. B. Synergie, Gamechanger, disruptiv', 'Mit Komma trennen. Steht eines trotzdem im Text, warnt die App beim Ergebnis.', '400'),
    zeile('e-lieblinge', 'Lieblingsbegriffe', 'lieblinge', 'z. B. Betriebssicherheit, digitaler Arbeitsplatz', 'Begriffe, die eure Firma gern verwendet. Claude nutzt sie, wo sie passen.', '400'));
}
function bereich(id, label, feld, rows, placeholder, hilfe, max) {
  return h('div', { class: 'field' }, h('label', { for: id }, label),
    h('textarea', { id, rows: String(rows), value: state.e[feld], maxlength: max, placeholder, oninput: (e) => setze(feld, e.target.value) }),
    hilfe ? h('p', { class: 'dim' }, hilfe) : null);
}
function serienUndAnfragen() {
  const e = state.e;
  return h('div', { class: 'panel' },
    h('div', null, h('h2', null, 'Serien'), h('p', { class: 'small' }, 'Wiederkehrende Formate. Jede Folge bekommt denselben Aufbau und dieselbe Zeile auf dem Bild, die App zählt mit.')),
    bereich('e-serien', 'Deine Serien, eine pro Zeile', 'serien', 3, 'Tech-Tipp der Woche\nAus dem Maschinenraum', null, '600'),
    h('div', { class: 'trenner' }),
    h('div', null, h('h2', null, 'Anfragen gewinnen'), h('p', { class: 'small' }, 'Für Posts mit dem Ziel «Anfragen gewinnen». Die App verwendet nur, was hier steht, und erfindet nichts dazu.')),
    bereich('e-angebote', 'Eure Angebote, eines pro Zeile', 'angebote', 3, 'Checkliste für die Citrix-Migration\n20 Minuten Kurz-Check eurer Umgebung, kostenlos', 'Klein und greifbar wirkt am besten: etwas, das man in einer Nachricht schicken oder in 20 Minuten erledigen kann.', '800'),
    chips('So melden sich Interessierte', L.KONTAKTWEGE, e.kontaktweg, (o) => setze('kontaktweg', o)),
    e.kontaktweg === 'Kommentar-Stichwort' ? zeile('e-stichwort', 'Stichwort für die Kommentare', 'kontaktStichwort', 'INFO', 'Ein kurzes Wort. Wer es unter den Post schreibt, bekommt das Angebot per Nachricht. Der Kommentar-Helfer erkennt es und schreibt dir die Nachricht vor.', '20') : null,
    e.kontaktweg === 'Buchungslink' ? zeile('e-adresse', 'Link zur Terminbuchung', 'kontaktAdresse', 'https://…', 'Zum Beispiel eine Seite von Microsoft Bookings. LinkedIn zeigt Posts mit Link oft weniger Leuten, das Kommentar-Stichwort bringt meist mehr.') : null,
    e.kontaktweg === 'E-Mail' ? zeile('e-adresse', 'E-Mail-Adresse', 'kontaktAdresse', 'kontakt@…') : null);
}
function bildvorlage() {
  const e = state.e; const v = L.VORGABE_EINSTELLUNGEN;
  const farbe = (id, label, feld) => h('div', { class: 'field' }, h('label', { for: id }, label),
    h('div', { class: 'row' }, h('input', { type: 'color', id, value: e[feld], oninput: (ev) => { setze(feld, ev.target.value); document.getElementById(id + '-wert').textContent = ev.target.value.toUpperCase(); zeichneMuster(); } }), h('span', { class: 'dim', id: id + '-wert' }, e[feld].toUpperCase())));
  const eigen = ['bildAkzent', 'bildGrund', 'bildLogo', 'bildSchrift'].some((k) => e[k] !== v[k]);
  return h('div', { class: 'panel' },
    h('div', null, h('h2', null, 'Bildvorlage'), h('p', { class: 'small' }, 'Gilt für das Bild zum Post und für die Karussell-Folien.')),
    h('div', { class: 'vorlage' },
      h('canvas', { id: 'muster', class: 'bild', width: '1200', height: '1200', role: 'img', 'aria-label': 'Vorschau der Bildvorlage' }),
      h('div', { class: 'col' },
        h('div', { class: 'split' }, farbe('e-akzent', 'Akzentfarbe', 'bildAkzent'), farbe('e-grund', 'Hintergrund', 'bildGrund')),
        chips('Logo', L.LOGO_POSITIONEN, e.bildLogo, (o) => setze('bildLogo', o)),
        chips('Schrift', L.BILD_SCHRIFTEN, e.bildSchrift, (o) => setze('bildSchrift', o)),
        eigen ? h('button', { class: 'btn small', type: 'button', style: 'align-self: flex-start', onclick: () => { for (const k of ['bildAkzent', 'bildGrund', 'bildLogo', 'bildSchrift']) setze(k, v[k]); render(); } }, 'Zurück zum flexunite-Look') : null)));
}
function zeichneMuster() { const c = document.getElementById('muster'); if (c) drawBild(c, 'Die beste Migration ist die, die niemand bemerkt'); }

// ---------- Datensicherung ----------
async function exportiere() {
  try {
    const daten = L.baueSicherung({ profil: state.profil, stil: state.stil, einstellungen: state.e, entwuerfe: state.drafts }, new Date().toISOString());
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl) throw new Error('nicht verfügbar');
    await dl.save({ filename: 'linkedin-post-generator-sicherung-' + today() + '.json', data: new Blob([JSON.stringify(daten, null, 1)], { type: 'application/json' }) });
    err = null; hint = 'Sicherung gespeichert: Profil, Stilvorlage, Einstellungen und ' + state.drafts.length + ' Entwürfe.';
  } catch { hint = null; err = 'Die Sicherung liess sich hier nicht speichern.'; }
  render();
}
async function waehleSicherung(datei) {
  state.sicherung = null; hint = null; err = null;
  try { if (datei) state.sicherung = L.leseSicherung(await datei.text()); } catch (e) { err = e.message; }
  render();
}
function importiere() {
  const s = state.sicherung; if (!s) return;
  run('Die Sicherung wird eingespielt', async () => {
    state.profil = s.profil; state.stil = s.stil; state.e = s.einstellungen;
    await saveProfil(); if (err) throw new Error(err);
    await saveEinstellungen(); if (err) throw new Error(err);
    for (const d of s.entwuerfe) await saveDraft(d);
    state.drafts.sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
    state.sicherung = null;
    hint = 'Sicherung eingespielt: Profil, Stilvorlage, Einstellungen und ' + s.entwuerfe.length + ' Entwürfe.';
  });
}
function sicherungKarte() {
  const s = state.sicherung;
  return h('div', { class: 'card' }, h('h2', null, 'Datensicherung'),
    h('p', { class: 'small' }, 'Eine Datei mit Firmenprofil, Stilvorlage, Einstellungen und allen Entwürfen. Der API-Schlüssel ist nicht darin.'),
    h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: exportiere }, 'Sicherung herunterladen'),
      h('label', { class: 'btn', for: 'import' }, 'Sicherung einspielen …'),
      h('input', { type: 'file', id: 'import', accept: 'application/json,.json', class: 'versteckt', onchange: (e) => waehleSicherung(e.target.files[0]) })),
    s ? h('div', { class: 'notice' },
      h('p', null, 'Sicherung' + (s.erstellt ? ' vom ' + new Date(s.erstellt).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' }) : '') + ' mit ' + s.entwuerfe.length + ' Entwürfen. Einspielen ersetzt Firmenprofil, Stilvorlage und Einstellungen. Entwürfe kommen dazu, gleiche werden überschrieben.'),
      h('div', { class: 'row', style: 'margin-top: 10px' },
        h('button', { class: 'btn primary small', type: 'button', disabled: !!busy, onclick: importiere }, 'Jetzt einspielen'),
        h('button', { class: 'btn small', type: 'button', onclick: () => { state.sicherung = null; render(); } }, 'Abbrechen'))) : null);
}

// ---------- Modell, Kosten und PIN (nur eigener Server) ----------
async function ladeVerbrauch() {
  try { state.verbrauch = await SERVER.verbrauch(); } catch { return; }
  const tippt = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  if (state.view === 'einstellungen' && !tippt && !busy) render();
}
function saveKi(modell) {
  const feld = document.getElementById('limit');
  const monatslimit = feld ? Number(String(feld.value).replace(',', '.')) || 0 : state.verbrauch.monatslimit;
  run('Modell und Monatslimit werden gespeichert', async () => {
    state.verbrauch = await SERVER.setzeKi({ modell: modell || state.verbrauch.modell, monatslimit });
    hint = 'Gespeichert. Es gilt ab dem nächsten Aufruf.';
  });
}
const usd = (n) => n.toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' USD';
function kostenKarte() {
  const v = state.verbrauch; if (!v) return null;
  const anteil = v.monatslimit > 0 ? Math.min(100, Math.round(v.kosten / v.monatslimit * 100)) : 0;
  const monat = new Date(v.monat + '-15').toLocaleString('de-CH', { month: 'long', year: 'numeric' });
  return h('div', { class: 'card' }, h('h2', null, 'Modell und Kosten'),
    h('div', { class: 'verbrauch' },
      h('div', { class: 'zahl' }, usd(v.kosten), h('span', null, v.monatslimit > 0 ? ' von ' + usd(v.monatslimit) : ' im ' + monat)),
      v.monatslimit > 0 ? h('div', { class: 'meter' + (anteil >= 90 ? ' voll' : ''), role: 'img', 'aria-label': anteil + ' Prozent des Monatslimits verbraucht' }, h('span', { style: 'width: ' + anteil + '%' })) : null,
      h('p', { class: 'dim' }, monat + ': ' + v.aufrufe + ' Aufrufe. Geschätzt aus den verbrauchten Tokens und den Listenpreisen, ohne Gebühren für die Websuche. Massgebend ist die Abrechnung in der Anthropic Console.')),
    h('div', { class: 'field', role: 'group', 'aria-label': 'Modell' }, h('div', { class: 'legend' }, 'Modell'),
      h('div', { class: 'modelle' }, v.modelle.map((m) => h('button', { class: 'modell', type: 'button', disabled: !!busy || !v.aenderbar, 'aria-pressed': String(m.id === v.modell), onclick: () => saveKi(m.id) },
        h('strong', null, m.name), h('span', null, m.hinweis), h('small', null, m.eingabe + ' / ' + m.ausgabe + ' USD je Mio. Tokens'))))),
    v.aenderbar ? [
      h('div', { class: 'field', style: 'max-width: 260px' }, h('label', { for: 'limit' }, 'Monatslimit in US-Dollar'),
        h('input', { type: 'number', id: 'limit', min: '0', max: '100000', step: '1', value: String(v.monatslimit || ''), placeholder: 'kein Limit', onkeydown: (e) => { if (e.key === 'Enter') saveKi(); } })),
      h('p', { class: 'dim' }, 'Ist das Limit erreicht, schreibt die App bis zum Monatsende keine Posts mehr. Wer nie eines festgelegt hat, hat 20 US-Dollar. Leer oder 0 heisst: kein Limit.' + (ORT === 'onedrive' ? ' Gilt nur für dich und nur in dieser App. Die Ausgabengrenze in der Anthropic Console wirkt zusätzlich.' : '')),
      h('button', { class: 'btn small', type: 'button', style: 'align-self: flex-start', disabled: !!busy, onclick: () => saveKi() }, 'Limit speichern'),
    ] : h('p', { class: 'dim' }, 'Modell und Limit lassen sich nur auf dem Rechner ändern, auf dem die App läuft: http://localhost:8091/#einstellungen.'));
}
function savePin(entfernen) {
  const feld = document.getElementById('pin-neu');
  run(entfernen ? 'Die PIN wird entfernt' : 'Die PIN wird gespeichert', async () => {
    state.pin = entfernen ? await SERVER.pin.entfernen() : await SERVER.pin.setzen(feld.value.trim());
    hint = entfernen ? 'Die PIN ist entfernt. Andere Geräte im Netz können die App erst wieder nutzen, wenn eine PIN festgelegt ist.' : 'PIN gespeichert. Andere Geräte im Netz fragen ab jetzt danach, 30 Tage lang einmal pro Browser.';
  });
}
function pinKarte() {
  const p = state.pin; if (!p) return null;
  return h('div', { class: 'card' }, h('h2', null, 'Zugriffsschutz mit PIN'),
    h('p', { class: 'small' }, p.gesetzt ? 'Eine PIN ist gesetzt. Andere Geräte im Netz müssen sie eingeben, bevor sie Entwürfe sehen oder Posts schreiben.' : 'Noch ist keine PIN festgelegt. Solange lässt sich die App nur auf diesem Rechner nutzen, damit niemand im Netz den Schlüssel auf deine Kosten verwendet.'),
    p.defekt ? h('p', { class: 'notice' }, 'Die gespeicherte PIN ist beschädigt. Andere Geräte im Netz bleiben gesperrt, bis du hier eine neue PIN festlegst.') : null,
    p.aenderbar ? [
      h('div', { class: 'field', style: 'max-width: 260px' }, h('label', { for: 'pin-neu' }, p.gesetzt ? 'Neue PIN' : 'PIN festlegen'),
        h('input', { type: 'password', id: 'pin-neu', inputmode: 'numeric', autocomplete: 'off', maxlength: '12', placeholder: '4 bis 12 Ziffern', onkeydown: (e) => { if (e.key === 'Enter') savePin(false); } })),
      h('div', { class: 'row' },
        h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => savePin(false) }, 'PIN speichern'),
        p.gesetzt && !p.defekt ? h('button', { class: 'btn small', type: 'button', disabled: !!busy, onclick: () => savePin(true) }, 'PIN entfernen') : null),
      h('p', { class: 'dim' }, 'Auf diesem Rechner (localhost:8091) braucht es nie eine PIN, damit du dich nicht aussperrst. Die PIN hält Neugierige fern. Die Verbindung im Netz bleibt unverschlüsselt.'),
    ] : h('p', { class: 'dim' }, 'Die PIN lässt sich nur auf dem Rechner ändern, auf dem die App läuft: http://localhost:8091/#einstellungen.'));
}
function entsperren() {
  const feld = document.getElementById('pin');
  run('Die PIN wird geprüft', async () => {
    await SERVER.pin.anmelden(feld.value.trim());
    location.reload();
  });
}
function viewGesperrt() {
  if (state.pin && !state.pin.gesetzt) return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Noch keine PIN festgelegt'), h('p', { class: 'lead' }, 'Auf anderen Geräten im Netz lässt sich die App erst nutzen, wenn auf dem Rechner, auf dem sie läuft, eine PIN festgelegt ist. Öffne dort http://localhost:8091/#einstellungen.')));
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Diese App ist geschützt'), h('p', { class: 'lead' }, 'Gib die PIN ein, die auf dem Rechner mit der App festgelegt wurde.')),
    h('div', { class: 'panel', style: 'max-width: 360px' },
      h('div', { class: 'field' }, h('label', { for: 'pin' }, 'PIN'),
        h('input', { type: 'password', id: 'pin', inputmode: 'numeric', autocomplete: 'off', maxlength: '12', disabled: !!busy, onkeydown: (e) => { if (e.key === 'Enter') entsperren(); } })),
      statusBlock(),
      h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: entsperren }, 'Entsperren')));
}
// Macht aus einer Karte einen aufklappbaren Abschnitt. Die erste Überschrift wird zur Kopfzeile, stand steht rechts daneben.
// Ob er offen ist, bleibt über das Neuzeichnen hinweg erhalten.
function abschnitt(id, el, stand, offenVorgabe = false) {
  if (!el) return null;
  const kopf = el.querySelector(':scope > h2, :scope > div:first-child > h2');
  if (!kopf) return el;
  const offen = id in state.offen ? state.offen[id] : offenVorgabe;
  const d = h('details', { class: 'card abschnitt', open: offen, ontoggle: (e) => { state.offen[id] = e.target.open; } },
    h('summary', null, h('h2', null, kopf.textContent), stand ? h('span', { class: 'dim' }, stand) : null));
  kopf.remove();
  d.append(h('div', { class: 'inhalt' }, ...el.childNodes));
  return d;
}
function viewEinstellungen() {
  const s = state.schluessel;
  const stand = { app: 'Ein Schlüssel ist hinterlegt.', env: 'Ein Schlüssel aus der Datei .env ist in Gebrauch.' };
  return h('div', { class: 'col' },
    h('div', null, h('h1', null, 'Einstellungen'), h('p', { class: 'lead' }, ORT === 'onedrive' ? 'Wie die App für dich schreibt. Die Einstellungen liegen in deinem OneDrive.' : SERVER ? 'Wie die App schreibt, gilt für alle Geräte, die sie öffnen.' : 'Wie die App schreibt. Die Einstellungen bleiben in diesem Browser.')),
    h('div', { class: 'zweispaltig' }, h('div', { class: 'spalte' },
    abschnitt('vorgaben', schreibvorgaben(), state.e.ton + ', ' + state.e.laenge, true),
    abschnitt('serien', serienUndAnfragen(), [L.serienListe(state.e.serien).length + ' Serien', L.angebotListe(state.e.angebote).length + ' Angebote'].join(', ')),
    abschnitt('bild', bildvorlage()),
    statusBlock(),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: saveEinstellungen }, 'Einstellungen speichern'))),
    h('div', { class: 'spalte' },
    s ? abschnitt('schluessel', h('div', { class: 'card' }, h('h2', null, 'Anthropic-API-Schlüssel'),
      h('p', { class: 'small' }, 'Damit Claude Posts schreiben kann, braucht die App einen Anthropic-API-Schlüssel. Die Aufrufe werden über dein Anthropic-Konto abgerechnet.'),
      h('p', { class: s.anderesGeraet ? 'notice' : 'small' }, stand[s.quelle] || (s.anderesGeraet ? 'Dein Schlüssel ist auf einem anderen Gerät verschlüsselt worden. Gib ihn hier einmal neu ein, dann gilt er auch auf diesem Gerät.' : 'Es ist noch kein Schlüssel hinterlegt.')),
      s.aenderbar ? [
        h('div', { class: 'field' }, h('label', { for: 'schluessel' }, s.quelle ? 'Neuen Schlüssel eingeben' : 'Schlüssel eingeben'),
          h('input', { type: 'password', id: 'schluessel', autocomplete: 'off', spellcheck: 'false', placeholder: 'sk-ant-…', disabled: !!busy, onkeydown: (e) => { if (e.key === 'Enter') saveSchluessel(); } })),
        h('p', { class: 'dim' }, 'Den Schlüssel legst du in der ', h('a', { href: 'https://platform.claude.com', target: '_blank', rel: 'noopener noreferrer' }, 'Anthropic Console'), ORT === 'onedrive' ? ' an. Die Kosten laufen über dein Anthropic-Konto.' : ' an. Er wird auf diesem Rechner gespeichert und danach nirgends mehr angezeigt.'),
        ORT === 'onedrive' ? h('p', { class: 'dim' }, 'Der Schlüssel liegt verschlüsselt in deinem OneDrive. Entschlüsseln kann ihn nur Teams auf dem Gerät, auf dem du ihn eingegeben hast. Auf jedem weiteren Gerät gibst du ihn einmal neu ein, danach gilt er auf allen. Lege für diese App trotzdem einen eigenen Schlüssel an und setze in der Anthropic Console eine tiefe Ausgabengrenze.') : null,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', disabled: !!busy, onclick: saveSchluessel }, 'Prüfen und speichern'),
          s.quelle === 'app' ? h('button', { class: 'btn', type: 'button', disabled: !!busy, onclick: deleteSchluessel }, 'Schlüssel entfernen') : null),
      ] : h('p', { class: 'notice' }, 'Ändern geht nur direkt auf dem Rechner, auf dem die App läuft. Öffne dort http://localhost:8091/#einstellungen im Browser. So kann niemand sonst im Netz den Schlüssel austauschen oder mitlesen.')), s.quelle ? 'hinterlegt' : 'fehlt', !s.quelle) : null,
    SERVER ? abschnitt('gruendlichkeit', h('div', { class: 'card' }, h('h2', null, 'Gründlichkeit'),
      h('p', { class: 'small' }, 'Wie lange Claude nachdenkt, bevor es Posts schreibt oder überarbeitet. Mehr Gründlichkeit kostet mehr.'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Gründlichkeit' }, L.GRUENDLICHKEIT.map((g) =>
        h('button', { class: 'chip', type: 'button', disabled: !!busy, 'aria-pressed': String(g === state.gruendlichkeit), onclick: () => saveGruendlichkeit(g) }, g + (g === L.GRUENDLICHKEIT[0] ? ' (Standard)' : '')))),
      h('p', { class: 'dim' }, (ORT === 'onedrive' ? 'Gilt nur für dich.' : 'Gilt für alle Geräte.') + ' Rückfragen und Themensuche sind davon nicht betroffen.')), state.gruendlichkeit) : null,
    SERVER ? abschnitt('kosten', kostenKarte(), state.verbrauch ? usd(state.verbrauch.kosten) + (state.verbrauch.monatslimit > 0 ? ' von ' + usd(state.verbrauch.monatslimit) : '') : null) : null,
    SERVER && SERVER.pin ? abschnitt('pin', pinKarte(), state.pin ? (state.pin.gesetzt ? 'gesetzt' : 'keine') : null, !!(state.pin && state.pin.aenderbar && !state.pin.gesetzt)) : null,
    abschnitt('sicherung', sicherungKarte(), null, !!state.sicherung),
    SERVER && SERVER.version ? versionBlock() : null)));
}
function render() {
  $menu.replaceChildren(...VIEWS.map(([id, label]) => h('button', { type: 'button', 'aria-current': state.view === id ? 'page' : null, onclick: () => go(id) }, label)));
  $storage.textContent = L.speicherHinweis(L.speicherOrt({ remote: store.remote, ort: ORT, gesperrt: state.gesperrt }));
  const view = { neu: viewNeu, themen: viewThemen, entwuerfe: viewEntwuerfe, kalender: viewKalender, kommentare: viewKommentare, profil: viewProfil, einstellungen: viewEinstellungen }[state.view] || viewNeu;
  $main.replaceChildren(state.gesperrt ? viewGesperrt() : view());
  redrawBild(); redrawFolien(); zeichneMuster();
}

// ---------- Start ----------
function start(saved) {
  loadLocal();
  if (saved && typeof saved === 'object') {
    for (const k of ['view', 'step', 'f', 'fragen', 'antworten', 'result', 'v', 'meinung']) if (saved[k] !== undefined) state[k] = saved[k];
    if (saved.profil) { state.profil = saved.profil; dirty.profil = true; }
    if (typeof saved.stil === 'string') { state.stil = saved.stil; dirty.stil = true; }
    if (saved.f) { state.fGeaendert = true; state.f = Object.assign({ art: 'Stichworte', notiz: '', serie: '', ziel: L.ZIELE[0], angebot: '' }, saved.f); }
  }
  wendeVorgabenAn();
  const fromHash = location.hash.slice(1);
  if (VIEWS.some(([id]) => id === fromHash)) state.view = fromHash;
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS.some(([id]) => id === v) && v !== state.view) { state.view = v; render(); } });
  render();
  initStore();
  if (SERVER) {
    // Die SharePoint-App kennt weder Version noch PIN. Im OneDrive kostet jedes Auffrischen viele Anfragen, darum dort nicht bei jedem Fokuswechsel.
    ladeEinstellungen();
    if (SERVER.version) ladeVersion();
    if (SERVER.verbrauch) ladeVerbrauch();
    if (ORT !== 'onedrive') addEventListener('focus', frischeAuf);
    if (SERVER.pin) SERVER.pin.status().then((p) => { state.pin = p; state.gesperrt = !p.angemeldet; render(); }, () => {});
  }
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify({ view: state.view, step: state.step, f: state.f, fragen: state.fragen, antworten: state.antworten, result: state.result, v: state.v, meinung: state.meinung, profil: dirty.profil ? state.profil : undefined, stil: dirty.stil ? state.stil : undefined })));
if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
