// Die Abläufe hinter den KI-Routen. Ohne Next und ohne Netz, damit sie mit gefälschter KI testbar sind.
import {
  BRANCHEN, LAENGEN, TOENE, abschluss, angebotListe, besteBeispiele, bildzeileOderErsterSatz, buildCarouselPrompt, buildHookPrompt, buildReplyPrompt,
  naechsteFolge, parseHook, parseReplies, parseSlides, serienListe, buildPostPrompt, buildQuestionsPrompt, buildRefinePrompt, buildTopicsPrompt, clip,
  extractJson, normFokus, ohneEszett, parseQuestions, parseTopics, parseVariants, safeUrl,
  type FrageAntwort, type Thema,
} from '@/lib/post-logic';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { entschluesseln, verschluesseln } from '@/lib/crypto/keybox';
import { KiAbbruch } from './antwort';
import { naechsterMonatsbeginn } from './verbrauch-datum';
import type { Antwort, Fehlercode, GespeicherterEntwurf, Ki, Rolle, Umfeld } from './typen';

export const MAX_UEBERARBEITUNGEN = 5;

const STATUS: Record<Fehlercode, number> = {
  nicht_angemeldet: 401, keine_firma: 403, verboten: 403, eingabe: 400, nicht_gefunden: 404, ueberarbeitungen_aufgebraucht: 400,
  kein_schluessel: 400, schluessel_ungueltig: 401, monatslimit: 402, limit: 429, tageslimit: 429, antwort_unlesbar: 502, zu_lang: 502, abgelehnt: 422, unbekannt: 500,
};

function fehler(code: Fehlercode, meldung: string, link?: string): Antwort {
  return { status: STATUS[code], body: link ? { fehler: code, meldung, link } : { fehler: code, meldung } };
}

function schluesselHinweis(code: 'kein_schluessel' | 'schluessel_ungueltig', rolle: Rolle): Antwort {
  if (rolle === 'verwalter') {
    return fehler(code, code === 'kein_schluessel'
      ? 'Es ist noch kein KI-Schlüssel hinterlegt. Hinterlege ihn in den Einstellungen.'
      : 'Der KI-Schlüssel wird von Anthropic nicht mehr angenommen. Hinterlege in den Einstellungen einen neuen.', '/einstellungen');
  }
  return fehler(code, code === 'kein_schluessel'
    ? 'Bitte deinen Verwalter, den Schlüssel zu hinterlegen.'
    : 'Der KI-Schlüssel eurer Firma gilt nicht mehr. Bitte deinen Verwalter, einen neuen zu hinterlegen.');
}

/** Übersetzt einen Fehler der KI in eine Antwort. Der Text des Fehlers wird nie weitergegeben, er könnte den Schlüssel enthalten. */
function kiFehler(e: unknown, rolle: Rolle): Antwort {
  if (e instanceof KiAbbruch) {
    if (e.grund === 'abgelehnt') return fehler('abgelehnt', 'Claude möchte dazu nichts schreiben. Formuliere die Stichworte anders.');
    if (e.grund === 'suche_zu_lang') return fehler('zu_lang', 'Die Suche im Netz hat zu lange gedauert. Versuche es noch einmal.');
    return fehler('zu_lang', 'Die Antwort von Claude wurde zu lang und ist unvollständig. Wähle eine kürzere Länge oder nur eine Sprache und versuche es noch einmal.');
  }
  const status = typeof e === 'object' && e !== null && 'status' in e ? (e as { status: unknown }).status : undefined;
  if (status === 401 || status === 403) return schluesselHinweis('schluessel_ungueltig', rolle);
  if (status === 429) return fehler('limit', 'Anthropic drosselt gerade die Anfragen eurer Firma. Versuche es in einer Minute noch einmal.');
  return fehler('unbekannt', 'Das hat nicht geklappt. Versuche es noch einmal.');
}

const UNLESBAR = () => fehler('antwort_unlesbar', 'Versuche es noch einmal.');

/**
 * Bucht einen Hilfsaufruf (Rückfragen, Themensuche, Hook-Check, Karussell, Kommentare, Überarbeiten) gegen das
 * Tageslimit der Person. Liefert eine Fehlerantwort, wenn es erreicht ist, sonst null.
 */
async function hilfeBuchen(u: Umfeld, firmaId: string): Promise<Antwort | null> {
  const h = await u.daten.hilfeBuchen(firmaId);
  if (h.erlaubt) return null;
  return fehler('tageslimit', `Du hast heute schon ${h.limit} Mal Hilfe von der KI geholt (Rückfragen, Themen, Hook-Check, Karussell, Kommentare, Überarbeiten). Morgen geht es weiter. Posts schreiben geht weiterhin, solange dein Monatslimit reicht.`);
}

type Bereit = { ok: true; firmaId: string; rolle: Rolle; ki: Ki } | { ok: false; antwort: Antwort };

async function vorbereiten(u: Umfeld): Promise<Bereit> {
  if (!(await u.daten.user())) return { ok: false, antwort: fehler('nicht_angemeldet', 'Melde dich an.') };
  const m = await u.daten.mitgliedschaft();
  if (!m) return { ok: false, antwort: fehler('keine_firma', 'Du gehörst noch zu keiner Firma.') };
  const chiffre = await u.daten.chiffre();
  if (!chiffre) return { ok: false, antwort: schluesselHinweis('kein_schluessel', m.rolle) };
  let schluessel: string;
  try {
    schluessel = entschluesseln(chiffre, u.secret, m.firmaId);
  } catch {
    return { ok: false, antwort: schluesselHinweis('kein_schluessel', m.rolle) };
  }
  return { ok: true, firmaId: m.firmaId, rolle: m.rolle, ki: u.ki(schluessel) };
}

async function verwalter(u: Umfeld): Promise<Antwort | null> {
  if (!(await u.daten.user())) return fehler('nicht_angemeldet', 'Melde dich an.');
  const m = await u.daten.mitgliedschaft();
  if (!m) return fehler('keine_firma', 'Du gehörst noch zu keiner Firma.');
  if (m.rolle !== 'verwalter') return fehler('verboten', 'Das dürfen nur Verwalter.');
  return null;
}

const text = (v: unknown): string => (typeof v === 'string' ? clip(v).trim() : '');
const objekt = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

function grundangaben(roh: Record<string, unknown>): { ton: string; laenge: string; branche: string } | null {
  const ton = text(roh.ton), laenge = text(roh.laenge) || 'Mittel', branche = text(roh.branche);
  if (!(TOENE as string[]).includes(ton) || !(LAENGEN as string[]).includes(laenge) || !BRANCHEN.includes(branche)) return null;
  return { ton, laenge, branche };
}

export async function fragen(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const b = await vorbereiten(u);
  if (!b.ok) return b.antwort;
  const roh = objekt(eingabe);
  const g = grundangaben(roh);
  const stichworte = text(roh.stichworte);
  if (!g || !stichworte) return fehler('eingabe', 'Gib ein paar Stichworte ein und wähle Ton und Branche.');
  const { profil } = await u.daten.profil(b.firmaId);
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  let antwort: string;
  try {
    antwort = await b.ki.text({ prompt: buildQuestionsPrompt({ stichworte, ton: g.ton, branche: g.branche, profil }), maxTokens: 2000 });
  } catch (e) {
    return kiFehler(e, b.rolle);
  }
  try {
    return { status: 200, body: { fragen: ohneEszett(parseQuestions(extractJson(antwort))) } };
  } catch {
    return UNLESBAR();
  }
}

export async function post(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const b = await vorbereiten(u);
  if (!b.ok) return b.antwort;
  const roh = objekt(eingabe);
  const g = grundangaben(roh);
  const stichworte = text(roh.stichworte);
  const notiz = text(roh.notiz);
  const t = roh.thema ? objekt(roh.thema) : null;
  const thema: Partial<Thema> | null = t && text(t.titel)
    ? { rubrik: text(t.rubrik), titel: text(t.titel), warum: text(t.warum), quelle_titel: text(t.quelle_titel), quelle_url: safeUrl(t.quelle_url) }
    : null;
  if (!g || (!stichworte && !thema && !notiz)) return fehler('eingabe', 'Gib ein paar Stichworte ein, füg eine Notiz ein oder wähle ein Thema.');
  const antworten: FrageAntwort[] = (Array.isArray(roh.antworten) ? roh.antworten : []).slice(0, 3)
    .map((a) => objekt(a)).map((a) => ({ frage: text(a.frage), antwort: text(a.antwort) })).filter((a) => a.frage);
  const { profil, stil, einstellungen } = await u.daten.profil(b.firmaId);

  // Angebot und Serie nur aus dem, was die Firma hinterlegt hat. Erfundenes wird abgelehnt.
  const anfragen = text(roh.ziel) === 'Anfragen gewinnen';
  const angebot = anfragen ? text(roh.angebot) : '';
  if (anfragen && !angebotListe(einstellungen.angebote).includes(angebot)) {
    return fehler('eingabe', 'Wähle eines der Angebote, die in den Einstellungen hinterlegt sind.');
  }
  const serienName = text(roh.serie);
  if (serienName && !serienListe(einstellungen.serien).includes(serienName)) return fehler('eingabe', 'Diese Serie gibt es in den Einstellungen nicht.');
  const lernstoff = await u.daten.lernstoff();
  const serie = serienName ? { name: serienName, nr: naechsteFolge(lernstoff, serienName) } : null;
  const beispiele = besteBeispiele(lernstoff, 2);

  const buchung = await u.daten.buchen(b.firmaId);
  if (!buchung.erlaubt || !buchung.buchung) {
    return fehler('monatslimit', `Du hast dein Monatslimit von ${buchung.limit} Posts erreicht. Ab dem ${naechsterMonatsbeginn(u.heute)} geht es weiter. Deine Entwürfe bleiben nutzbar.`);
  }
  let antwort: string;
  try {
    antwort = await b.ki.text({
      prompt: buildPostPrompt({ stichworte, ton: g.ton, laenge: g.laenge, branche: g.branche, profil, stil, antworten, thema, meinung: text(roh.meinung), einstellungen,
        notiz: stichworte ? '' : notiz, serie, beispiele, ziel: anfragen ? 'Anfragen gewinnen' : 'Sichtbarkeit', angebot }),
      maxTokens: 16000,
    });
  } catch (e) {
    await u.daten.zuruecknehmen(buchung.buchung);
    return kiFehler(e, b.rolle);
  }
  try {
    const gelesen = ohneEszett(parseVariants(extractJson(antwort)));
    // Schlusszeile und feste Hashtags setzt die App selbst, darauf ist bei der KI kein Verlass
    const varianten = gelesen.varianten.map((v) => ({ ...v, text: abschluss(v.text, einstellungen) }));
    const pruefen = gelesen.pruefen;
    const entwurf = {
      // Bei Posts aus Notizen nie den rohen Anfang der Notiz: Er enthält oft Ticketnummer oder Kundennamen.
      titel: ohneEszett((thema?.titel || stichworte || bildzeileOderErsterSatz(varianten[0]) || 'Post aus einer Notiz').slice(0, 120)), ton: g.ton, varianten, pruefen,
      quelle: thema ? { titel: ohneEszett(thema.quelle_titel ?? ''), url: thema.quelle_url ?? null } : null,
      serie, angebot: angebot || null, ausNotiz: !stichworte && !thema && !!notiz,
    };
    const id = await u.daten.entwurfSpeichern(entwurf, buchung.buchung);
    return { status: 200, body: { id, varianten, pruefen, serie: entwurf.serie, angebot: entwurf.angebot, ausNotiz: entwurf.ausNotiz } };
  } catch {
    await u.daten.zuruecknehmen(buchung.buchung);
    return UNLESBAR();
  }
}

/** Montag der laufenden Woche als JJJJ-MM-TT, in Schweizer Zeit. */
export function wochenbeginn(heute: Date): string {
  // Schweizer Zeit, wie die Datenbank beim Speichern prüft
  const [j, m, t] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(heute).split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Unterschrift des Servers unter einer Themenliste. Wer direkt in die Datenbank schreibt, kann sie nicht erzeugen. */
function themenSignatur(secret: string, firmaId: string, branche: string, woche: string, fokus: string, themen: unknown): string {
  return createHmac('sha256', secret).update(JSON.stringify(['themen', firmaId, branche, woche, fokus, themen])).digest('base64url');
}
function signaturGilt(erwartet: string, gegeben: unknown): boolean {
  if (typeof gegeben !== 'string') return false;
  const a = Buffer.from(erwartet), b = Buffer.from(gegeben);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function themen(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const b = await vorbereiten(u);
  if (!b.ok) return b.antwort;
  const branche = text(objekt(eingabe).branche);
  if (!BRANCHEN.includes(branche)) return fehler('eingabe', 'Diese Branche gibt es noch nicht.');
  // Gesucht wird einmal je Firma, Branche, Woche und Suchgebiet. Danach kommt die gespeicherte Liste.
  const fokus = ohneEszett(normFokus(objekt(eingabe).fokus));
  const woche = wochenbeginn(u.heute);
  const da = await u.daten.themenLaden(branche, woche, fokus);
  if (da && signaturGilt(themenSignatur(u.secret, b.firmaId, branche, woche, fokus, da.themen), da.signatur)) {
    try {
      return { status: 200, body: { themen: ohneEszett(parseTopics({ themen: da.themen })), stand: woche, ohneSuche: da.ohne_suche, fokus } };
    } catch { /* gespeicherte Liste unbrauchbar: neu suchen */ }
  }
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  let antwort: string;
  try {
    antwort = await b.ki.text({ prompt: buildTopicsPrompt({ branche, heute: u.heute.toISOString().slice(0, 10), fokus }), maxTokens: 8000, websuche: true });
  } catch (e) {
    return kiFehler(e, b.rolle);
  }
  try {
    const liste = ohneEszett(parseTopics(extractJson(antwort)));
    await u.daten.themenSpeichern(branche, woche, fokus, liste, false, themenSignatur(u.secret, b.firmaId, branche, woche, fokus, liste));
    return { status: 200, body: { themen: liste, stand: woche, ohneSuche: false, fokus } };
  } catch {
    return UNLESBAR();
  }
}

/** Ersetzt ß in einem Strom. Jedes Zeichen wird für sich ersetzt, darum kann an Stückgrenzen nichts durchrutschen. */
async function* stromOhneEszett(quelle: AsyncIterable<string>, erstes: string, amEnde: (ganzerText: string) => Promise<void>): AsyncIterable<string> {
  let alles = ohneEszett(erstes);
  yield alles;
  for await (const teil of quelle) {
    const sauber = ohneEszett(teil);
    alles += sauber;
    yield sauber;
  }
  await amEnde(alles);
}

export async function ueberarbeiten(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const b = await vorbereiten(u);
  if (!b.ok) return b.antwort;
  const roh = objekt(eingabe);
  const wunsch = text(roh.wunsch);
  const nr = roh.variante;
  if (typeof roh.entwurfId !== 'string' || !wunsch || (nr !== 0 && nr !== 1 && nr !== 2)) return fehler('eingabe', 'Sag kurz, was am Text anders werden soll.');
  const entwurf = await u.daten.entwurfLaden(roh.entwurfId);
  if (!entwurf || !entwurf.varianten[nr]) return fehler('nicht_gefunden', 'Diesen Entwurf gibt es nicht mehr.');
  if (entwurf.ueberarbeitungen >= MAX_UEBERARBEITUNGEN) {
    return fehler('ueberarbeitungen_aufgebraucht', `Ein Entwurf lässt sich höchstens ${MAX_UEBERARBEITUNGEN} Mal überarbeiten. Erzeuge neue Varianten oder ändere den Text von Hand.`);
  }
  const { profil, einstellungen } = await u.daten.profil(b.firmaId);
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  // Erst zählen, dann die KI rufen: so umgeht keine gleichzeitige Anfrage die Grenze.
  // Kommt kein vollständiger Text zurück, wird die Überarbeitung wieder freigegeben.
  if (!(await u.daten.ueberarbeitungZaehlen(entwurf.id))) {
    return fehler('ueberarbeitungen_aufgebraucht', `Ein Entwurf lässt sich höchstens ${MAX_UEBERARBEITUNGEN} Mal überarbeiten. Erzeuge neue Varianten oder ändere den Text von Hand.`);
  }
  const freigeben = () => u.daten.ueberarbeitungZuruecknehmen(entwurf.id);
  const quelle = b.ki.strom({ prompt: buildRefinePrompt({ text: entwurf.varianten[nr].text, wunsch, profil, einstellungen }), maxTokens: 4000 })[Symbol.asyncIterator]();
  // Das erste Stück abwarten: Fehler wie ein ungültiger Schlüssel kommen so noch als saubere Fehlerantwort an.
  let erstes: IteratorResult<string>;
  try {
    erstes = await quelle.next();
  } catch (e) {
    await freigeben();
    return kiFehler(e, b.rolle);
  }
  if (erstes.done) { await freigeben(); return UNLESBAR(); }
  const rest: AsyncIterable<string> = { [Symbol.asyncIterator]: () => quelle };
  let gespeichert = false;
  const innen = stromOhneEszett(rest, erstes.value, async (ganz) => {
    if (!ganz.trim()) return;
    const neu = abschluss(ganz.trim(), einstellungen);
    // Hook-Note und Folien gehören zum alten Text und fallen weg, wie im Prototyp
    const varianten = entwurf.varianten.map((v, i) => {
      if (i !== nr) return v;
      const { hook: _hook, folien: _folien, ...rest } = v;
      return { ...rest, text: neu };
    });
    await u.daten.entwurfAktualisieren(entwurf.id, varianten);
    gespeichert = true;
  });
  async function* strom(): AsyncIterable<string> {
    try {
      yield* innen;
    } finally {
      if (!gespeichert) await freigeben();
    }
  }
  return { status: 200, strom: strom() };
}

export async function schluesselSetzen(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const nein = await verwalter(u);
  if (nein) return nein;
  const firmaId = (await u.daten.mitgliedschaft())!.firmaId;
  const roh = objekt(eingabe).schluessel;
  const schluessel = typeof roh === 'string' ? roh.trim() : '';
  if (!/^sk-ant-[A-Za-z0-9_-]{10,300}$/.test(schluessel)) return fehler('eingabe', 'Das sieht nicht nach einem Schlüssel von Anthropic aus. Er beginnt mit sk-ant-.');
  try {
    await u.ki(schluessel).pruefen();
  } catch (e) {
    const a = kiFehler(e, 'verwalter');
    if (a.status === 401) return fehler('schluessel_ungueltig', 'Anthropic nimmt diesen Schlüssel nicht an. Prüfe, ob er vollständig kopiert ist und das Konto eine Zahlungsart hat.');
    return a;
  }
  const endung = schluessel.slice(-4);
  await u.daten.schluesselSetzen(verschluesseln(schluessel, u.secret, firmaId), endung);
  return { status: 200, body: { endung } };
}

export async function schluesselEntfernen(u: Umfeld): Promise<Antwort> {
  const nein = await verwalter(u);
  if (nein) return nein;
  await u.daten.schluesselEntfernen();
  return { status: 200, body: { ok: true } };
}

export async function limitSetzen(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const nein = await verwalter(u);
  if (nein) return nein;
  const n = objekt(eingabe).limitProPerson;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > 1000) return fehler('eingabe', 'Das Limit ist eine ganze Zahl von 1 bis 1000.');
  await u.daten.limitSetzen(n);
  return { status: 200, body: { limitProPerson: n } };
}

type Gewaehlt = { ok: true; b: Extract<Bereit, { ok: true }>; entwurf: GespeicherterEntwurf; nr: number } | { ok: false; antwort: Antwort };

/** Lädt einen eigenen Entwurf und eine Variante daraus. Fremde Entwürfe sieht die Datenbank nicht. */
async function varianteWaehlen(u: Umfeld, eingabe: unknown): Promise<Gewaehlt> {
  const b = await vorbereiten(u);
  if (!b.ok) return { ok: false, antwort: b.antwort };
  const roh = objekt(eingabe);
  const nr = roh.variante;
  if (typeof roh.entwurfId !== 'string' || (nr !== 0 && nr !== 1 && nr !== 2)) return { ok: false, antwort: fehler('eingabe', 'Wähle eine Variante.') };
  const entwurf = await u.daten.entwurfLaden(roh.entwurfId);
  if (!entwurf || !entwurf.varianten[nr]) return { ok: false, antwort: fehler('nicht_gefunden', 'Diesen Entwurf gibt es nicht mehr.') };
  return { ok: true, b, entwurf, nr };
}

/** Bewertet den ersten Satz. Zählt nicht als Post, aber als Hilfsaufruf. Die Bewertung bleibt an der Variante gespeichert. */
export async function hook(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const w = await varianteWaehlen(u, eingabe);
  if (!w.ok) return w.antwort;
  const { b, entwurf, nr } = w;
  const v = entwurf.varianten[nr];
  const { profil, einstellungen } = await u.daten.profil(b.firmaId);
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  let antwort: string;
  try {
    antwort = await b.ki.text({ prompt: buildHookPrompt({ text: v.text, profil, einstellungen, vorher: v.hook?.vorher ?? null }), maxTokens: 4000 });
  } catch (e) {
    return kiFehler(e, b.rolle);
  }
  try {
    const bewertung = ohneEszett(parseHook(extractJson(antwort)));
    await u.daten.entwurfAktualisieren(entwurf.id, entwurf.varianten.map((x, i) => (i === nr ? { ...x, hook: bewertung } : x)));
    return { status: 200, body: bewertung };
  } catch {
    return UNLESBAR();
  }
}

/** Macht aus einer Variante Folien für ein Karussell. Zählt nicht als Post, aber als Hilfsaufruf. */
export async function karussell(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const w = await varianteWaehlen(u, eingabe);
  if (!w.ok) return w.antwort;
  const { b, entwurf, nr } = w;
  const { einstellungen } = await u.daten.profil(b.firmaId);
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  let antwort: string;
  try {
    antwort = await b.ki.text({ prompt: buildCarouselPrompt({ text: entwurf.varianten[nr].text, einstellungen }), maxTokens: 4000 });
  } catch (e) {
    return kiFehler(e, b.rolle);
  }
  try {
    const folien = ohneEszett(parseSlides(extractJson(antwort)));
    await u.daten.entwurfAktualisieren(entwurf.id, entwurf.varianten.map((x, i) => (i === nr ? { ...x, bildzeile: x.bildzeile || bildzeileOderErsterSatz(x), folien } : x)));
    return { status: 200, body: { folien } };
  } catch {
    return UNLESBAR();
  }
}

/** Schlägt Antworten auf einen eingefügten Kommentar vor. Liest und schreibt nichts auf LinkedIn. */
export async function antworten(u: Umfeld, eingabe: unknown): Promise<Antwort> {
  const b = await vorbereiten(u);
  if (!b.ok) return b.antwort;
  const roh = objekt(eingabe);
  const kommentar = text(roh.kommentar);
  if (!kommentar) return fehler('eingabe', 'Füg zuerst den Kommentar ein.');
  const { profil, einstellungen } = await u.daten.profil(b.firmaId);
  const gesperrt = await hilfeBuchen(u, b.firmaId);
  if (gesperrt) return gesperrt;
  let antwort: string;
  try {
    antwort = await b.ki.text({ prompt: buildReplyPrompt({ kommentar, post: text(roh.post), profil, einstellungen, angebot: text(roh.angebot) }), maxTokens: 2000 });
  } catch (e) {
    return kiFehler(e, b.rolle);
  }
  try {
    return { status: 200, body: ohneEszett(parseReplies(extractJson(antwort))) };
  } catch {
    return UNLESBAR();
  }
}
