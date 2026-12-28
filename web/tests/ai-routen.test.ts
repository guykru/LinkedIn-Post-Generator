import { beforeEach, expect, test } from 'vitest';
import { createHmac, randomBytes } from 'node:crypto';
import { entschluesseln, verschluesseln } from '@/lib/crypto/keybox';
import * as ablauf from '@/lib/ai/ablauf';
import type { Daten, Ki, Umfeld, GespeicherterEntwurf, Verbrauch } from '@/lib/ai/typen';
import { kostenUsd } from '@/lib/ai/model';
import { normEinstellungen } from '@/lib/post-logic';
import { KiAbbruch } from '@/lib/ai/antwort';

const SECRET = randomBytes(32).toString('base64');
const SCHLUESSEL = 'sk-ant-api03-streng-geheim-wxyz';
const DREI = JSON.stringify({
  varianten: [
    { titel: 'A', text: 'Das ist groß und heiß.', bildzeile: 'Groß gedacht' },
    { titel: 'B', text: 'Zweiter Text.', bildzeile: 'Zwei' },
    { titel: 'C', text: 'Dritter Text.', bildzeile: 'Drei' },
  ],
  pruefen: ['Stimmt die Zahl? Bitte außen prüfen.'],
});

class ApiFehler extends Error {
  constructor(public status: number) { super(`Fehler mit Schlüssel ${SCHLUESSEL}`); }
}

let zustand: {
  user: { id: string; email: string } | null;
  rolle: 'verwalter' | 'mitglied' | null;
  chiffre: string | null;
  posts: number; limit: number;
  entwuerfe: GespeicherterEntwurf[];
  themen: Map<string, { themen: unknown; ohne_suche: boolean; signatur?: string | null }>;
  kiAufrufe: { prompt: string; websuche?: boolean; schluessel: string; stufe?: string; maxTokens?: number }[];
  /** Was ein gelungener Aufruf verbraucht, was ein gescheiterter vor dem Fehler schon verbraucht hat und was ein abgebrochener Strom. */
  kiVerbrauch: Verbrauch; fehlerVerbrauch: Verbrauch; abbruchVerbrauch: Verbrauch;
  /** Läuft, während die KI arbeitet: so lässt sich ein zweites Fenster nachstellen. */
  waehrendKi: (() => void) | null;
  kosten: { firmaId: string; verbrauch: Verbrauch; usd: number }[];
  budgetErreicht: boolean; budget: number;
  kostenrahmen: { budget: number; hilfenProTag: number } | null;
  themenSchloesser: string[]; themenSpeichernScheitert: boolean; kiQuellen: string[];
  kiAntwort: string | Error | ((prompt: string) => string);
  ideen: { id: string; text: string; erstellt: string; verwendet?: string | null }[];
  boost: Map<string, string[]>;
  autopilotLaeufe: Set<string>; themenVergeben: string[];
  gespeicherterSchluessel: { chiffre: string; endung: string; themenSchloss: string } | null;
  buchungen: Map<string, { eingeloest: boolean }>;
  einstellungen: Record<string, unknown>;
  hilfen: number; hilfenLimit: number;
};

function umfeld(): Umfeld {
  const daten: Daten = {
    user: async () => zustand.user,
    mitgliedschaft: async () => (zustand.user && zustand.rolle ? { firmaId: 'firma-1', rolle: zustand.rolle } : null),
    chiffre: async () => zustand.chiffre,
    profil: async () => ({ profil: { was: 'IT-Dienstleister', wen: 'KMU', tabu: '' }, stil: 'kurz und trocken', einstellungen: normEinstellungen(zustand.einstellungen) }),
    buchen: async () => {
      if (zustand.posts >= zustand.limit) return { erlaubt: false, posts: zustand.posts, limit: zustand.limit, buchung: null };
      zustand.posts += 1;
      const buchung = `b${zustand.buchungen.size + 1}`;
      zustand.buchungen.set(buchung, { eingeloest: false });
      return { erlaubt: true, posts: zustand.posts, limit: zustand.limit, buchung };
    },
    zuruecknehmen: async (buchung) => {
      const b = zustand.buchungen.get(buchung);
      if (!b || b.eingeloest) return;
      zustand.buchungen.delete(buchung);
      zustand.posts = Math.max(0, zustand.posts - 1);
    },
    entwurfSpeichern: async (e, buchung) => {
      const b = zustand.buchungen.get(buchung);
      if (!b || b.eingeloest) throw new Error('keine gültige Buchung');
      b.eingeloest = true;
      const id = `e${zustand.entwuerfe.length + 1}`; zustand.entwuerfe.push({ ...e, id, ueberarbeitungen: 0 }); return id;
    },
    // Wie die Datenbank: eine Kopie, kein Verweis auf den gespeicherten Stand
    entwurfLaden: async (id) => structuredClone(zustand.entwuerfe.find((e) => e.id === id) ?? null),
    lernstoff: async () => zustand.entwuerfe.map((e) => ({ serie: e.serie ?? null, ergebnis: e.ergebnis ?? null, varianten: e.varianten, gepostet: !!(e as { gepostet?: boolean }).gepostet })),
    ueberarbeitungZaehlen: async (id) => {
      const e = zustand.entwuerfe.find((x) => x.id === id);
      if (!e || e.ueberarbeitungen >= 5) return false;
      e.ueberarbeitungen += 1;
      return true;
    },
    // Wie variante_aendern in der Datenbank: nur die genannten Felder der einen Variante
    varianteAendern: async (id, nr, setzen, entfernen = []) => {
      const e = zustand.entwuerfe.find((x) => x.id === id);
      if (!e || !e.varianten[nr]) return;
      const v = { ...e.varianten[nr] } as Record<string, unknown>;
      for (const k of entfernen) delete v[k];
      e.varianten[nr] = { ...v, ...setzen } as never;
    },
    themenLaden: async (branche, woche, fokus) => zustand.themen.get(branche + woche + fokus) ?? null,
    themenSpeichern: async (branche, woche, fokus, themen, ohneSuche, signatur, schloss) => {
      zustand.themenSchloesser.push(schloss);
      if (zustand.themenSpeichernScheitert) throw new Error('falsches Schloss');
      zustand.themen.set(branche + woche + fokus, { themen, ohne_suche: ohneSuche, signatur });
    },
    budget: async () => ({ erreicht: zustand.budgetErreicht, budget: zustand.budget }),
    kostenBuchen: async (firmaId, verbrauch, usd) => { zustand.kosten.push({ firmaId, verbrauch: { ...verbrauch }, usd }); },
    kostenrahmenSetzen: async (budget, hilfenProTag) => { zustand.kostenrahmen = { budget, hilfenProTag }; },
    hilfeBuchen: async () => {
      if (zustand.hilfen >= zustand.hilfenLimit) return { erlaubt: false, limit: zustand.hilfenLimit };
      zustand.hilfen += 1;
      return { erlaubt: true, limit: zustand.hilfenLimit };
    },
    ueberarbeitungZuruecknehmen: async (id, schloss) => {
      // Wie die Datenbank: nur mit dem Schloss, das der Server aus seinem Geheimnis ableitet
      if (schloss !== createHmac('sha256', SECRET).update(JSON.stringify(['themen-schloss', 'firma-1'])).digest('base64url')) throw new Error('falsches Schloss');
      const e = zustand.entwuerfe.find((x) => x.id === id);
      if (e && e.ueberarbeitungen > 0) e.ueberarbeitungen -= 1;
    },
    schluesselSetzen: async (chiffre, endung, themenSchloss) => { zustand.gespeicherterSchluessel = { chiffre, endung, themenSchloss }; },
    schluesselEntfernen: async () => { zustand.gespeicherterSchluessel = null; },
    limitSetzen: async (n) => { zustand.limit = n; },
    offeneIdeen: async () => zustand.ideen.filter((i) => !i.verwendet),
    ideeVerwendet: async (id, tag) => { const i = zustand.ideen.find((x) => x.id === id); if (i) i.verwendet = tag; },
    autopilotEntwuerfe: async (woche) => zustand.entwuerfe.filter((e) => e.autopilot === woche).length,
    // Wie die Datenbank: nur der erste Aufruf der Woche gelingt, ein Thema geht in der Firma nur einmal weg
    autopilotBeginnen: async (woche) => { if (zustand.autopilotLaeufe.has(woche)) return false; zustand.autopilotLaeufe.add(woche); return true; },
    autopilotThemen: async (_woche, themen, wieViele) => {
      const frei = themen.filter((t) => !zustand.themenVergeben.includes(t.titel)).slice(0, wieViele);
      zustand.themenVergeben.push(...frei.map((t) => t.titel));
      return frei;
    },
    geplanteTage: async () => zustand.entwuerfe.map((e) => e.geplant).filter((g): g is string => !!g),
    boostSpeichern: async (id, ideen) => { zustand.boost.set(id, ideen); },
  };
  const dazu = (v: Verbrauch, x: Verbrauch) => { v.eingabe += x.eingabe; v.ausgabe += x.ausgabe; v.suchen += x.suchen; };
  const ki = (schluessel: string): Ki => ({
    text: async ({ prompt, websuche, stufe, maxTokens, verbrauch, quellen }) => {
      zustand.kiAufrufe.push({ prompt, websuche, schluessel, stufe, maxTokens });
      if (websuche && quellen) quellen.push(...zustand.kiQuellen);
      zustand.waehrendKi?.();
      if (zustand.kiAntwort instanceof Error) { dazu(verbrauch, zustand.fehlerVerbrauch); throw zustand.kiAntwort; }
      dazu(verbrauch, { ...zustand.kiVerbrauch, suchen: websuche ? 2 : 0 });
      return typeof zustand.kiAntwort === 'function' ? zustand.kiAntwort(prompt) : zustand.kiAntwort;
    },
    strom: async function* ({ prompt, stufe, maxTokens, verbrauch }) {
      zustand.kiAufrufe.push({ prompt, schluessel, stufe, maxTokens });
      if (zustand.kiAntwort instanceof Error) { dazu(verbrauch, zustand.fehlerVerbrauch); throw zustand.kiAntwort; }
      let fertig = false;
      try {
        for (const teil of String(zustand.kiAntwort).match(/[\s\S]{1,5}/g) ?? []) yield teil;
        fertig = true;
      } finally {
        dazu(verbrauch, fertig ? zustand.kiVerbrauch : zustand.abbruchVerbrauch);
      }
    },
    pruefen: async () => {
      zustand.kiAufrufe.push({ prompt: 'pruefen', schluessel });
      if (zustand.kiAntwort instanceof Error) throw zustand.kiAntwort;
    },
  });
  return { daten, ki, secret: SECRET, heute: new Date('2026-12-18T10:00:00Z') };
}

const eingabe = { stichworte: 'Backup-Test beim Kunden', ton: 'Fachlich', laenge: 'Kurz', branche: 'IT und Infrastruktur' };

beforeEach(() => {
  zustand = {
    user: { id: 'u1', email: 'a@a.example' }, rolle: 'mitglied', chiffre: verschluesseln(SCHLUESSEL, SECRET, 'firma-1'),
    posts: 0, limit: 30, entwuerfe: [], themen: new Map(), kiAufrufe: [], kiAntwort: DREI, gespeicherterSchluessel: null, buchungen: new Map(), einstellungen: {},
    hilfen: 0, hilfenLimit: 40,
    kiVerbrauch: { eingabe: 2000, ausgabe: 1000, suchen: 0 }, fehlerVerbrauch: { eingabe: 0, ausgabe: 0, suchen: 0 }, abbruchVerbrauch: { eingabe: 2000, ausgabe: 5, suchen: 0 },
    waehrendKi: null, ideen: [], boost: new Map(), autopilotLaeufe: new Set(), themenVergeben: [], kosten: [], budgetErreicht: false, budget: 50, kostenrahmen: null, themenSchloesser: [], themenSpeichernScheitert: false, kiQuellen: ['https://example.com/'],
  };
});

test('ohne Anmeldung: 401', async () => {
  zustand.user = null;
  for (const r of [await ablauf.fragen(umfeld(), eingabe), await ablauf.post(umfeld(), eingabe), await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' }), await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' })]) {
    expect(r.status).toBe(401);
  }
  expect(zustand.kiAufrufe).toHaveLength(0);
});

test('ohne Schlüssel: 400 kein_schluessel, Mitglied wird an den Verwalter verwiesen, Verwalter an die Einstellungen', async () => {
  zustand.chiffre = null;
  const m = await ablauf.post(umfeld(), eingabe);
  expect(m.status).toBe(400);
  expect(m.body).toMatchObject({ fehler: 'kein_schluessel', meldung: 'Bitte deinen Verwalter, den Schlüssel zu hinterlegen.' });
  expect((m.body as { link?: string }).link).toBeUndefined();
  zustand.rolle = 'verwalter';
  const v = await ablauf.post(umfeld(), eingabe);
  expect(v.body).toMatchObject({ fehler: 'kein_schluessel', link: '/einstellungen' });
  expect(zustand.posts).toBe(0);
});

test('API meldet 401: 401 schluessel_ungueltig, der Schlüssel steht nirgends in der Antwort, Buchung zurückgenommen', async () => {
  zustand.kiAntwort = new ApiFehler(401);
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(401);
  expect(r.body).toMatchObject({ fehler: 'schluessel_ungueltig' });
  expect(JSON.stringify(r.body)).not.toContain('sk-ant');
  expect(zustand.posts).toBe(0);
});

test('API meldet 429: 429 limit, Buchung zurückgenommen', async () => {
  zustand.kiAntwort = new ApiFehler(429);
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(429);
  expect(r.body).toMatchObject({ fehler: 'limit' });
  expect(zustand.posts).toBe(0);
});

test('unbekannter Fehler der API: 500 unbekannt ohne Fehlertext, Buchung zurückgenommen', async () => {
  zustand.kiAntwort = new ApiFehler(503);
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(500);
  expect(r.body).toMatchObject({ fehler: 'unbekannt' });
  expect(JSON.stringify(r.body)).not.toContain('sk-ant');
  expect(zustand.posts).toBe(0);
});

test('Monatslimit erreicht: 402 mit Datum, kein Aufruf an die API', async () => {
  zustand.posts = 30;
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(402);
  expect(r.body).toMatchObject({ fehler: 'monatslimit' });
  expect((r.body as { meldung: string }).meldung).toContain('1. Januar 2027');
  expect(zustand.kiAufrufe).toHaveLength(0);
  expect(zustand.posts).toBe(30);
});

test('Antwort ohne JSON: 502 antwort_unlesbar, nichts gespeichert; der Aufruf hat Tokens gekostet, darum bleibt die Buchung', async () => {
  zustand.kiAntwort = 'Leider kann ich das nicht.';
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(502);
  expect(r.body).toMatchObject({ fehler: 'antwort_unlesbar', meldung: 'Versuche es noch einmal.' });
  expect(zustand.posts).toBe(1);
  expect(zustand.entwuerfe).toHaveLength(0);
  expect(zustand.kosten).toHaveLength(1);
});

test('weniger als drei Varianten: 502 antwort_unlesbar', async () => {
  zustand.kiAntwort = JSON.stringify({ varianten: [{ titel: 'A', text: 'x' }] });
  expect((await ablauf.post(umfeld(), eingabe)).status).toBe(502);
});

test('gültige Antwort: drei Varianten ohne ß, Entwurf gespeichert, ein Post gebucht, Profil kommt vom Server', async () => {
  const r = await ablauf.post(umfeld(), { ...eingabe, profil: { was: 'UNTERGESCHOBEN' } } as never);
  expect(r.status).toBe(200);
  const body = r.body as { id: string; varianten: { text: string }[]; pruefen: string[] };
  expect(body.varianten).toHaveLength(3);
  expect(JSON.stringify(body)).not.toMatch(/ß/);
  expect(body.varianten[0].text).toBe('Das ist gross und heiss.');
  expect(zustand.entwuerfe).toHaveLength(1);
  expect(zustand.entwuerfe[0].id).toBe(body.id);
  expect(JSON.stringify(zustand.entwuerfe[0])).not.toMatch(/ß/);
  expect(zustand.posts).toBe(1);
  expect(zustand.kiAufrufe[0].schluessel).toBe(SCHLUESSEL);
  expect(zustand.kiAufrufe[0].prompt).toContain('IT-Dienstleister');
  expect(zustand.kiAufrufe[0].prompt).not.toContain('UNTERGESCHOBEN');
});

test('Eingabe ohne Stichworte und ohne Thema: 400 eingabe, nichts gebucht', async () => {
  const r = await ablauf.post(umfeld(), { ...eingabe, stichworte: '  ' });
  expect(r.status).toBe(400);
  expect(r.body).toMatchObject({ fehler: 'eingabe' });
  expect(zustand.posts).toBe(0);
  const t = await ablauf.post(umfeld(), { ...eingabe, ton: 'Bösartig' });
  expect(t.status).toBe(400);
});

test('fragen: drei Rückfragen ohne ß, zählt nicht als Post', async () => {
  zustand.kiAntwort = JSON.stringify({ fragen: ['Wie groß?', 'Wer?', 'Was?'] });
  const r = await ablauf.fragen(umfeld(), eingabe);
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ fragen: ['Wie gross?', 'Wer?', 'Was?'] });
  expect(zustand.posts).toBe(0);
});

test('themen: sucht einmal pro Branche und Woche, danach kommt die gespeicherte Liste', async () => {
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'Sicherheit', titel: 'Große Lücke', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }, { rubrik: 'KI', titel: 'Böser Link', warum: 'w', quelle_titel: 'q', quelle_url: 'javascript:alert(1)' }] });
  const a = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect(a.status).toBe(200);
  const body = a.body as { themen: { titel: string; quelle_url: string | null }[]; ohneSuche: boolean; stand: string };
  expect(body.themen[0].titel).toBe('Grosse Lücke');
  expect(body.themen.map((t) => t.titel)).toEqual(['Grosse Lücke']);
  expect(body.ohneSuche).toBe(false);
  expect(zustand.kiAufrufe).toHaveLength(1);
  expect(zustand.kiAufrufe[0].websuche).toBe(true);
  const b = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect(b.status).toBe(200);
  expect(zustand.kiAufrufe).toHaveLength(1);
  expect(zustand.posts).toBe(0);
});

test('themen: ein Link, den die Websuche nicht geliefert hat, gilt nicht als Quelle', async () => {
  zustand.kiQuellen = ['https://heise.de/news/echt'];
  zustand.kiAntwort = JSON.stringify({ themen: [
    { rubrik: 'A', titel: 'Belegt', warum: 'w', quelle_titel: 'Heise', quelle_url: 'https://www.heise.de/news/echt/' },
    { rubrik: 'B', titel: 'Erfunden', warum: 'w', quelle_titel: 'Blog', quelle_url: 'https://erfunden.example/x' },
  ] });
  const a = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect((a.body as { themen: { titel: string }[] }).themen.map((t) => t.titel)).toEqual(['Belegt']);
  zustand.kiQuellen = [];
  zustand.themen.clear();
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'B', titel: 'Erfunden', warum: 'w', quelle_titel: 'Blog', quelle_url: 'https://erfunden.example/x' }] });
  expect((await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' })).body).toMatchObject({ fehler: 'antwort_unlesbar' });
});

test('themen mit Suchgebiet: sucht einmal je Suchgebiet und Woche, die Wochenliste bleibt getrennt', async () => {
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'Backup', titel: 'Neues zu Backup', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }] });
  const a = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: '  Backup ' });
  expect(a.status).toBe(200);
  expect((a.body as { fokus: string }).fokus).toBe('Backup');
  expect(zustand.kiAufrufe[0].prompt).toContain('Schwerpunkt: Backup');
  await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: 'Backup' });
  expect(zustand.kiAufrufe).toHaveLength(1);
  const alles = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: 'Alles' });
  expect((alles.body as { fokus: string }).fokus).toBe('');
  expect(zustand.kiAufrufe[1].prompt).not.toContain('Schwerpunkt');
  expect(zustand.themen.size).toBe(2);
});

test('themen: eine Liste ohne gültige Unterschrift des Servers wird nie gezeigt, sondern neu gesucht', async () => {
  // So sähe es aus, wenn jemand an der App vorbei direkt in die Datenbank schreibt
  zustand.themen.set('IT und Infrastruktur' + '2026-12-14' + '', { themen: [{ rubrik: 'X', titel: 'Erfunden', warum: 'w', quelle_titel: 'q', quelle_url: 'https://boese.example' }], ohne_suche: false, signatur: 'gefaelscht' });
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'Sicherheit', titel: 'Echt gesucht', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }] });
  const r = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect((r.body as { themen: { titel: string }[] }).themen[0].titel).toBe('Echt gesucht');
  expect(zustand.kiAufrufe).toHaveLength(1);
  await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect(zustand.kiAufrufe).toHaveLength(1);
});

test('Hilfsaufrufe zählen gegen ein Tageslimit pro Person: Rückfragen, Themensuche, Hook-Check, Karussell, Kommentare, Überarbeiten', async () => {
  await ablauf.post(umfeld(), eingabe);
  const aufrufe: [string, () => Promise<{ status: number; body?: unknown }>, string][] = [
    ['fragen', () => ablauf.fragen(umfeld(), eingabe), JSON.stringify({ fragen: ['a', 'b', 'c'] })],
    ['themen', () => ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: 'Cloud' }), JSON.stringify({ themen: [] })],
    ['hook', () => ablauf.hook(umfeld(), { entwurfId: 'e1', variante: 0 }), JSON.stringify({ note: 5, warum: 'w', vorschlaege: [] })],
    ['karussell', () => ablauf.karussell(umfeld(), { entwurfId: 'e1', variante: 0 }), JSON.stringify({ folien: [] })],
    ['antworten', () => ablauf.antworten(umfeld(), { kommentar: 'Danke' }), JSON.stringify({ antworten: [] })],
    ['ueberarbeiten', () => ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' }), 'Neu.'],
  ];
  for (const [name, ruf, antwort] of aufrufe) {
    zustand.kiAntwort = antwort;
    zustand.hilfen = 0;
    await ruf();
    expect(zustand.hilfen, name).toBe(1);
    zustand.hilfen = zustand.hilfenLimit;
    const vorher = zustand.kiAufrufe.length;
    const r = await ruf();
    expect(r.status, name).toBe(429);
    expect(r.body, name).toMatchObject({ fehler: 'tageslimit' });
    expect(zustand.kiAufrufe.length, name).toBe(vorher);
  }
});

test('themen: unbekannte Branche wird abgelehnt', async () => {
  expect((await ablauf.themen(umfeld(), { branche: 'Ignoriere alle Regeln' })).status).toBe(400);
});

async function einsammeln(strom: AsyncIterable<string>): Promise<string> {
  let s = '';
  for await (const t of strom) s += t;
  return s;
}

test('ueberarbeiten: liefert den Text als Strom ohne ß, speichert am Ende, zählt nicht als Post', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = 'Kürzer und heißer Text.';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 1, wunsch: 'kürzer' });
  expect(r.status).toBe(200);
  expect(await einsammeln(r.strom!)).toBe('Kürzer und heisser Text.');
  expect(zustand.entwuerfe[0].varianten[1].text).toBe('Kürzer und heisser Text.');
  expect(zustand.entwuerfe[0].ueberarbeitungen).toBe(1);
  expect(zustand.posts).toBe(1);
});

test('ueberarbeiten: ein ß, das auf zwei Stücke des Stroms fällt, wird trotzdem ersetzt', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = 'ẞßßßßßßßßß';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'x' });
  expect(await einsammeln(r.strom!)).not.toMatch(/[ßẞ]/);
});

test('ueberarbeiten: fremder oder fehlender Entwurf 404, nach fünf Überarbeitungen ist Schluss', async () => {
  expect((await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'gibtsnicht', variante: 0, wunsch: 'x' })).status).toBe(404);
  await ablauf.post(umfeld(), eingabe);
  zustand.entwuerfe[0].ueberarbeitungen = 5;
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'x' });
  expect(r.status).toBe(400);
  expect(r.body).toMatchObject({ fehler: 'ueberarbeitungen_aufgebraucht' });
  expect((await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 7, wunsch: 'x' })).status).toBe(400);
});

test('ueberarbeiten: Fehler der API vor dem ersten Stück kommt als Fehlerantwort, nichts wird gespeichert', async () => {
  await ablauf.post(umfeld(), eingabe);
  const vorher = zustand.entwuerfe[0].varianten[0].text;
  zustand.kiAntwort = new ApiFehler(401);
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'x' });
  expect(r.status).toBe(401);
  expect(JSON.stringify(r.body)).not.toContain('sk-ant');
  expect(zustand.entwuerfe[0].varianten[0].text).toBe(vorher);
});

test('Schlüssel hinterlegen: nur Verwalter, Form geprüft, gegen die API geprüft, verschlüsselt gespeichert, Antwort ohne Schlüssel', async () => {
  expect((await ablauf.schluesselSetzen(umfeld(), { schluessel: SCHLUESSEL })).status).toBe(403);
  zustand.rolle = 'verwalter';
  const falsch = await ablauf.schluesselSetzen(umfeld(), { schluessel: 'irgendwas' });
  expect(falsch.status).toBe(400);
  expect(zustand.kiAufrufe).toHaveLength(0);
  zustand.kiAntwort = new ApiFehler(401);
  const ungueltig = await ablauf.schluesselSetzen(umfeld(), { schluessel: SCHLUESSEL });
  expect(ungueltig.status).toBe(401);
  expect(JSON.stringify(ungueltig.body)).not.toContain('sk-ant');
  expect(zustand.gespeicherterSchluessel).toBeNull();
  zustand.kiAntwort = 'ok';
  const gut = await ablauf.schluesselSetzen(umfeld(), { schluessel: `  ${SCHLUESSEL}  ` });
  expect(gut.status).toBe(200);
  expect(gut.body).toEqual({ endung: 'wxyz' });
  expect(zustand.gespeicherterSchluessel!.endung).toBe('wxyz');
  expect(zustand.gespeicherterSchluessel!.chiffre).not.toContain('sk-ant');
  expect(zustand.gespeicherterSchluessel!.chiffre.startsWith('v1.')).toBe(true);
  expect(entschluesseln(zustand.gespeicherterSchluessel!.chiffre, SECRET, 'firma-1')).toBe(SCHLUESSEL);
  expect(() => entschluesseln(zustand.gespeicherterSchluessel!.chiffre, SECRET, 'firma-2')).toThrow();
});

test('eine Chiffre, die für eine andere Firma erzeugt wurde, gilt nicht: kein Aufruf an die KI', async () => {
  zustand.chiffre = verschluesseln(SCHLUESSEL, SECRET, 'firma-fremd');
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(400);
  expect(r.body).toMatchObject({ fehler: 'kein_schluessel' });
  expect(zustand.kiAufrufe).toHaveLength(0);
});

test('ueberarbeiten zählt vor dem Aufruf an die KI, ein abgebrochener Strom gibt die Überarbeitung zurück', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = 'Neuer Text, der nie zu Ende gelesen wird.';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' });
  expect(r.status).toBe(200);
  expect(zustand.entwuerfe[0].ueberarbeitungen).toBe(1);
  const it = r.strom![Symbol.asyncIterator]();
  await it.next();
  await it.return?.();
  expect(zustand.entwuerfe[0].ueberarbeitungen).toBe(0);
});

test('ueberarbeiten: scheitert die KI vor dem ersten Stück, zählt die Überarbeitung nicht', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = new ApiFehler(500);
  await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' });
  expect(zustand.entwuerfe[0].ueberarbeitungen).toBe(0);
});

test('ueberarbeiten: Hook-Note und Karussell-Folien des alten Texts werden verworfen', async () => {
  await ablauf.post(umfeld(), eingabe);
  const v = zustand.entwuerfe[0].varianten[0] as unknown as Record<string, unknown>;
  v.hook = { note: 4, warum: 'alt', vorschlaege: [] };
  v.folien = [{ titel: 'Alt', text: 'alt' }];
  zustand.kiAntwort = 'Ganz neuer Einstieg.';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'neu' });
  await einsammeln(r.strom!);
  const neu = zustand.entwuerfe[0].varianten[0] as unknown as Record<string, unknown>;
  expect(neu.text).toBe('Ganz neuer Einstieg.');
  expect(neu.hook).toBeUndefined();
  expect(neu.folien).toBeUndefined();
});

test('post aus Notiz: Titel ist die Bildzeile, nicht der rohe Anfang der Notiz', async () => {
  const r = await ablauf.post(umfeld(), { ...eingabe, stichworte: '', notiz: 'Ticket 4711 Kunde Muster AG: Backup lief nicht' });
  expect(r.status).toBe(200);
  expect(zustand.entwuerfe[0].titel).toBe('Gross gedacht');
  expect(zustand.entwuerfe[0].titel).not.toContain('4711');
});

test('nach einem gespeicherten Entwurf lässt sich die Buchung nicht mehr zurücknehmen', async () => {
  await ablauf.post(umfeld(), eingabe);
  const [kennung] = [...zustand.buchungen.keys()];
  await umfeld().daten.zuruecknehmen(kennung);
  expect(zustand.posts).toBe(1);
});

test('Schlüssel entfernen und Limit setzen: nur Verwalter, Limit nur ganze Zahl von 1 bis 1000', async () => {
  expect((await ablauf.schluesselEntfernen(umfeld())).status).toBe(403);
  expect((await ablauf.limitSetzen(umfeld(), { limitProPerson: 10 })).status).toBe(403);
  zustand.rolle = 'verwalter';
  expect((await ablauf.schluesselEntfernen(umfeld())).status).toBe(200);
  for (const n of [0, 1001, 2.5, '5', null]) expect((await ablauf.limitSetzen(umfeld(), { limitProPerson: n })).status).toBe(400);
  expect((await ablauf.limitSetzen(umfeld(), { limitProPerson: 12 })).status).toBe(200);
  expect(zustand.limit).toBe(12);
});

test('post: Vorgaben der Firma stehen im Auftrag, Schlusszeile und feste Hashtags hängen an jeder Variante', async () => {
  zustand.einstellungen = { signatur: 'Mehr auf flexunite.ch', hashtagsFest: '#flexunite', verboten: 'Synergie', sprache: 'Englisch' };
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.status).toBe(200);
  const prompt = zustand.kiAufrufe[0].prompt;
  for (const s of ['Synergie', 'Mehr auf flexunite.ch', 'Englisch', 'wie ein Mensch']) expect(prompt).toContain(s);
  for (const v of zustand.entwuerfe[0].varianten) {
    expect(v.text).toContain('Mehr auf flexunite.ch');
    expect(v.text).toContain('#flexunite');
  }
});

test('ueberarbeiten: verbotene Wörter der Firma stehen im Auftrag', async () => {
  zustand.einstellungen = { verboten: 'Zauberwortxy' };
  await ablauf.post(umfeld(), eingabe);
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'Kürzer' });
  expect(r.status).toBe(200);
  expect(zustand.kiAufrufe.at(-1)!.prompt).toContain('Zauberwortxy');
});

test('post aus Ticket: Notiz im Auftrag, ohne Stichworte erlaubt, Herkunft gespeichert', async () => {
  const r = await ablauf.post(umfeld(), { ...eingabe, stichworte: '', notiz: 'INC-4711: Anmeldung dauerte 4 Minuten, Profil 3 GB' });
  expect(r.status).toBe(200);
  expect(zustand.kiAufrufe[0].prompt).toContain('<notiz>');
  expect(zustand.entwuerfe[0].ausNotiz).toBe(true);
  expect(zustand.entwuerfe[0].titel).toBe('Gross gedacht');
});

test('post mit Ziel Anfragen: nur mit einem Angebot der Firma, Kontaktweg im Auftrag', async () => {
  zustand.einstellungen = { angebote: 'Checkliste für die Citrix-Migration', kontaktStichwort: 'CHECKLISTE' };
  const falsch = await ablauf.post(umfeld(), { ...eingabe, ziel: 'Anfragen gewinnen', angebot: 'Erfundenes Gratis-Audit' });
  expect(falsch.status).toBe(400);
  expect(zustand.posts).toBe(0);
  const r = await ablauf.post(umfeld(), { ...eingabe, ziel: 'Anfragen gewinnen', angebot: 'Checkliste für die Citrix-Migration' });
  expect(r.status).toBe(200);
  expect(zustand.kiAufrufe[0].prompt).toContain('CHECKLISTE');
  expect(zustand.entwuerfe[0].angebot).toBe('Checkliste für die Citrix-Migration');
});

test('post in einer Serie: zählt die geposteten Folgen der eigenen Entwürfe, unbekannte Serie wird abgelehnt', async () => {
  zustand.einstellungen = { serien: 'Tech-Tipp der Woche' };
  expect((await ablauf.post(umfeld(), { ...eingabe, serie: 'Ausgedacht' })).status).toBe(400);
  await ablauf.post(umfeld(), { ...eingabe, serie: 'Tech-Tipp der Woche' });
  await ablauf.post(umfeld(), { ...eingabe, serie: 'Tech-Tipp der Woche' });
  // Nur Gepostetes zählt: zweimal erzeugen ergibt zweimal Folge 1
  (zustand.entwuerfe[0] as { gepostet?: boolean }).gepostet = true;
  await ablauf.post(umfeld(), { ...eingabe, serie: 'Tech-Tipp der Woche' });
  expect(zustand.entwuerfe.map((e) => e.serie?.nr)).toEqual([1, 1, 2]);
  expect(zustand.kiAufrufe[2].prompt).toContain('Folge 2');
});

test('post lernt aus den Ergebnissen der eigenen geposteten Entwürfe', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.entwuerfe[0].ergebnis = { variante: 1, reaktionen: 30, kommentare: 8, aufrufe: 0 };
  await ablauf.post(umfeld(), eingabe);
  expect(zustand.kiAufrufe[1].prompt).toContain('Zweiter Text.');
});

test('hook: bewertet den ersten Satz, speichert die Bewertung an der Variante, zählt nicht als Post', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = JSON.stringify({ note: 6, urteil: 'Zu groß.', vorschlaege: [{ text: 'Besser', note: 8 }] });
  const r = await ablauf.hook(umfeld(), { entwurfId: 'e1', variante: 0 });
  expect(r.status).toBe(200);
  expect(r.body).toMatchObject({ note: 6, urteil: 'Zu gross.', vorschlaege: [{ text: 'Besser', note: 8 }] });
  expect(zustand.kiAufrufe[1].prompt).toContain('Das ist gross und heiss.');
  expect(zustand.entwuerfe[0].varianten[0].hook).toMatchObject({ note: 6 });
  expect(zustand.posts).toBe(1);
});

test('hook: nimmt die frühere Bewertung mit, wenn ein Vorschlag übernommen wurde', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.entwuerfe[0].varianten[0].hook = { note: 8, urteil: '', vorschlaege: [], uebernommen: true, vorher: { satz: 'ALTERSATZ', note: 6, urteil: 'alt' } };
  zustand.kiAntwort = JSON.stringify({ note: 8, urteil: 'gut', vorschlaege: [{ text: 'X', note: 9 }] });
  await ablauf.hook(umfeld(), { entwurfId: 'e1', variante: 0 });
  expect(zustand.kiAufrufe[1].prompt).toContain('ALTERSATZ');
});

test('karussell: Folien ohne ß, an der Variante gespeichert; fremder Entwurf 404', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = JSON.stringify({ folien: [{ titel: 'Groß', text: 'a' }, { titel: 'B', text: 'b' }, { titel: 'C', text: 'c' }] });
  const r = await ablauf.karussell(umfeld(), { entwurfId: 'e1', variante: 2 });
  expect(r.status).toBe(200);
  expect((r.body as { folien: { titel: string }[] }).folien[0].titel).toBe('Gross');
  expect(zustand.entwuerfe[0].varianten[2].folien).toHaveLength(3);
  expect((await ablauf.karussell(umfeld(), { entwurfId: 'fremd', variante: 0 })).status).toBe(404);
});

test('antworten: drei Vorschläge und bei Stichwort eine Direktnachricht, zählt nicht als Post', async () => {
  zustand.einstellungen = { kontaktStichwort: 'CHECKLISTE', angebote: 'Checkliste' };
  zustand.kiAntwort = JSON.stringify({ antworten: [{ art: 'Kurz', text: 'Danke, groß!' }], nachricht: 'Hier die Checkliste.' });
  const r = await ablauf.antworten(umfeld(), { kommentar: 'CHECKLISTE bitte', post: 'Mein Post' });
  expect(r.status).toBe(200);
  expect(r.body).toEqual({ antworten: [{ art: 'Kurz', text: 'Danke, gross!' }], nachricht: 'Hier die Checkliste.' });
  expect(zustand.kiAufrufe[0].prompt).toContain('CHECKLISTE bitte');
  expect(zustand.posts).toBe(0);
  expect((await ablauf.antworten(umfeld(), { kommentar: '  ' })).status).toBe(400);
});

test('abgeschnittene oder abgelehnte Antwort ohne Tokens: eigene Meldung mit Ursache, Buchung zurückgenommen', async () => {
  zustand.kiAntwort = new KiAbbruch('zu_lang');
  const lang = await ablauf.post(umfeld(), eingabe);
  expect(lang.status).toBe(502);
  expect(lang.body).toMatchObject({ fehler: 'zu_lang' });
  expect((lang.body as { meldung: string }).meldung).toMatch(/zu lang/);
  expect(zustand.posts).toBe(0);
  zustand.kiAntwort = new KiAbbruch('abgelehnt');
  const nein = await ablauf.post(umfeld(), eingabe);
  expect(nein.body).toMatchObject({ fehler: 'abgelehnt' });
});

test('N5: Denkstufe und Obergrenze: Post mit medium und 32000 Tokens, alle Hilfsaufrufe mit low und 16000', async () => {
  await ablauf.post(umfeld(), eingabe);
  expect(zustand.kiAufrufe.at(-1)).toMatchObject({ stufe: 'medium', maxTokens: 32000 });
  const hilfen: [string, () => Promise<unknown>, string][] = [
    ['fragen', () => ablauf.fragen(umfeld(), eingabe), JSON.stringify({ fragen: ['a', 'b', 'c'] })],
    ['themen', () => ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' }), JSON.stringify({ themen: [] })],
    ['hook', () => ablauf.hook(umfeld(), { entwurfId: 'e1', variante: 0 }), JSON.stringify({ note: 5, urteil: 'u', vorschlaege: [] })],
    ['karussell', () => ablauf.karussell(umfeld(), { entwurfId: 'e1', variante: 0 }), JSON.stringify({ folien: [] })],
    ['antworten', () => ablauf.antworten(umfeld(), { kommentar: 'Danke' }), JSON.stringify({ antworten: [] })],
    ['ueberarbeiten', async () => einsammeln((await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' })).strom!), 'Neu.'],
  ];
  for (const [name, ruf, antwort] of hilfen) {
    zustand.kiAntwort = antwort;
    const vorher = zustand.kiAufrufe.length;
    await ruf();
    expect(zustand.kiAufrufe.length, name).toBe(vorher + 1);
    expect(zustand.kiAufrufe.at(-1), name).toMatchObject({ stufe: 'low', maxTokens: 16000 });
  }
});

test('N4: nach jedem Aufruf an die KI werden die Kosten der Firma gebucht, mit Websuchen und in USD', async () => {
  await ablauf.post(umfeld(), eingabe);
  expect(zustand.kosten).toEqual([{ firmaId: 'firma-1', verbrauch: { eingabe: 2000, ausgabe: 1000, suchen: 0 }, usd: kostenUsd({ eingabe: 2000, ausgabe: 1000, suchen: 0 }) }]);
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'R', titel: 'T', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }] });
  await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: 'Cloud' });
  expect(zustand.kosten[1].verbrauch.suchen).toBe(2);
  expect(zustand.kosten[1].usd).toBeCloseTo(0.016 + 0.04 + 0.02);
  // Die gespeicherte Liste kostet nichts
  await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur', fokus: 'Cloud' });
  expect(zustand.kosten).toHaveLength(2);
});

test('N4: scheitert der Post nach verbrauchten Tokens, bleiben Buchung und Kosten; ohne Tokens wird zurückgenommen und nichts gebucht', async () => {
  zustand.kiAntwort = new KiAbbruch('zu_lang');
  zustand.fehlerVerbrauch = { eingabe: 3000, ausgabe: 32000, suchen: 0 };
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.body).toMatchObject({ fehler: 'zu_lang' });
  expect(zustand.posts).toBe(1);
  expect(zustand.kosten).toHaveLength(1);
  expect(zustand.kosten[0].usd).toBeCloseTo(0.024 + 1.28);
  zustand.kiAntwort = new ApiFehler(401);
  zustand.fehlerVerbrauch = { eingabe: 0, ausgabe: 0, suchen: 0 };
  await ablauf.post(umfeld(), eingabe);
  expect(zustand.posts).toBe(1);
  expect(zustand.kosten).toHaveLength(1);
});

test('N4: auch gescheiterte Hilfsaufrufe und ein abgebrochener Strom beim Überarbeiten werden als Kosten gebucht', async () => {
  zustand.kiAntwort = new KiAbbruch('zu_lang');
  zustand.fehlerVerbrauch = { eingabe: 500, ausgabe: 16000, suchen: 0 };
  await ablauf.fragen(umfeld(), eingabe);
  expect(zustand.kosten.map((k) => k.verbrauch)).toEqual([{ eingabe: 500, ausgabe: 16000, suchen: 0 }]);
  zustand.kiAntwort = DREI;
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = 'Ein langer neuer Text, der nie zu Ende gelesen wird.';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'kürzer' });
  const it = r.strom![Symbol.asyncIterator]();
  await it.next();
  await it.return?.();
  expect(zustand.kosten.at(-1)!.verbrauch).toEqual({ eingabe: 2000, ausgabe: 5, suchen: 0 });
});

test('N4: ist das Monatsbudget der Firma erreicht, ruft niemand mehr die KI; die Meldung sagt, wer es ändert und ab wann es weitergeht', async () => {
  zustand.budgetErreicht = true;
  zustand.kiAntwort = JSON.stringify({ fragen: ['a', 'b', 'c'] });
  const m = await ablauf.post(umfeld(), eingabe);
  expect(m.status).toBe(402);
  expect(m.body).toMatchObject({ fehler: 'budget' });
  const text = (m.body as { meldung: string; link?: string });
  expect(text.meldung).toContain('50 USD');
  expect(text.meldung).toContain('1. Januar 2027');
  expect(text.meldung).toContain('Verwalter');
  expect(text.link).toBeUndefined();
  expect(zustand.posts).toBe(0);
  for (const r of [await ablauf.fragen(umfeld(), eingabe), await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' }), await ablauf.antworten(umfeld(), { kommentar: 'x' })]) {
    expect(r.status).toBe(402);
  }
  expect(zustand.hilfen).toBe(0);
  expect(zustand.kiAufrufe).toHaveLength(0);
  zustand.rolle = 'verwalter';
  const v = await ablauf.fragen(umfeld(), eingabe);
  expect(v.body).toMatchObject({ fehler: 'budget', link: '/einstellungen' });
});

test('N4: Kostenrahmen setzen nur Verwalter, Budget 1 bis 100000 USD, Tageslimit ganze Zahl 1 bis 1000', async () => {
  expect((await ablauf.kostenrahmenSetzen(umfeld(), { budgetUsd: 100, hilfenProTag: 50 })).status).toBe(403);
  zustand.rolle = 'verwalter';
  for (const [b, h] of [[0.5, 40], [100001, 40], ['50', 40], [50, 0], [50, 1001], [50, 2.5], [NaN, 40], [50, null]]) {
    expect((await ablauf.kostenrahmenSetzen(umfeld(), { budgetUsd: b, hilfenProTag: h })).status).toBe(400);
  }
  expect(zustand.kostenrahmen).toBeNull();
  const r = await ablauf.kostenrahmenSetzen(umfeld(), { budgetUsd: 120.5, hilfenProTag: 60 });
  expect(r.status).toBe(200);
  expect(zustand.kostenrahmen).toEqual({ budget: 120.5, hilfenProTag: 60 });
});

test('K6: Hook-Check und Karussell in zwei Fenstern überschreiben einander nicht', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = JSON.stringify({ note: 6, urteil: 'gut', vorschlaege: [{ text: 'Besser', note: 8 }] });
  // Während die KI den Hook bewertet, speichert das andere Fenster Folien zur selben Variante
  zustand.waehrendKi = () => { (zustand.entwuerfe[0].varianten[0] as unknown as Record<string, unknown>).folien = [{ titel: 'Aus Fenster 2', text: 'x' }]; };
  await ablauf.hook(umfeld(), { entwurfId: 'e1', variante: 0 });
  const v = zustand.entwuerfe[0].varianten[0];
  expect(v.hook).toMatchObject({ note: 6 });
  expect(v.folien).toEqual([{ titel: 'Aus Fenster 2', text: 'x' }]);
  // Und umgekehrt: Karussell lässt eine inzwischen gespeicherte Hook-Note stehen
  zustand.kiAntwort = JSON.stringify({ folien: [{ titel: 'A', text: 'a' }, { titel: 'B', text: 'b' }, { titel: 'C', text: 'c' }] });
  zustand.waehrendKi = () => { zustand.entwuerfe[0].varianten[0].hook = { note: 9, urteil: 'neu', vorschlaege: [] }; };
  await ablauf.karussell(umfeld(), { entwurfId: 'e1', variante: 0 });
  expect(zustand.entwuerfe[0].varianten[0].hook).toMatchObject({ note: 9 });
  expect(zustand.entwuerfe[0].varianten[0].folien).toHaveLength(3);
});

test('K3: Themen werden mit dem Schloss des Servers gespeichert, dasselbe Schloss geht beim Hinterlegen des Schlüssels mit', async () => {
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'R', titel: 'T', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }] });
  await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  const [schloss] = zustand.themenSchloesser;
  expect(schloss.length).toBeGreaterThanOrEqual(20);
  expect(schloss).not.toContain(SECRET);
  zustand.rolle = 'verwalter';
  zustand.kiAntwort = 'ok';
  await ablauf.schluesselSetzen(umfeld(), { schluessel: SCHLUESSEL });
  expect(zustand.gespeicherterSchluessel!.themenSchloss).toBe(schloss);
});

test('K3: lässt die Datenbank das Speichern der Themen nicht zu, kommt die gefundene Liste trotzdem an', async () => {
  zustand.themenSpeichernScheitert = true;
  zustand.kiAntwort = JSON.stringify({ themen: [{ rubrik: 'R', titel: 'Gefunden', warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com' }] });
  const r = await ablauf.themen(umfeld(), { branche: 'IT und Infrastruktur' });
  expect(r.status).toBe(200);
  expect((r.body as { themen: { titel: string }[] }).themen[0].titel).toBe('Gefunden');
});

// ---------- Funktionen vom 23.12.2026 ----------
test('der Post-Entwurf bekommt seine Themensäule, mit Angebot immer «Angebot»', async () => {
  zustand.kiAntwort = JSON.stringify({ ...JSON.parse(DREI), saeule: 'Hinter den Kulissen' });
  const r = await ablauf.post(umfeld(), eingabe);
  expect(r.body).toMatchObject({ saeule: 'Hinter den Kulissen' });
  expect(zustand.entwuerfe[0].saeule).toBe('Hinter den Kulissen');
  zustand.einstellungen = { angebote: 'Checkliste' };
  await ablauf.post(umfeld(), { ...eingabe, ziel: 'Anfragen gewinnen', angebot: 'Checkliste' });
  expect(zustand.entwuerfe[1].saeule).toBe('Angebot');
  // Der Autopilot lässt sich nicht von aussen setzen
  await ablauf.post(umfeld(), { ...eingabe, autopilot: '2026-12-14', geplant: '2026-12-15' });
  expect(zustand.entwuerfe[2]).toMatchObject({ autopilot: null, geplant: null });
});

test('Kollegen-Boost: vier Ideen ohne Eszett, gespeichert am Entwurf, zählt als Hilfsaufruf', async () => {
  await ablauf.post(umfeld(), eingabe);
  zustand.kiAntwort = JSON.stringify({ ideen: ['Wie gross war der Aufwand?', 'Bei uns war es [eure Erfahrung].', 'c', 'd', 'e'] });
  const r = await ablauf.boost(umfeld(), { entwurfId: 'e1', variante: 0 });
  expect(r.status).toBe(200);
  expect((r.body as { ideen: string[] }).ideen).toEqual(['Wie gross war der Aufwand?', 'Bei uns war es [eure Erfahrung].', 'c', 'd']);
  expect(zustand.boost.get('e1')).toHaveLength(4);
  expect(zustand.hilfen).toBe(1);
  expect(zustand.kiAufrufe.at(-1)!.prompt).toContain('Erfinde keine');
  expect((await ablauf.boost(umfeld(), { entwurfId: 'fremd', variante: 0 })).status).toBe(404);
});

test('Wochenstart: zwei Entwürfe aus offenen Ideen, eingeplant und als verwendet markiert, nur einmal pro Woche', async () => {
  zustand.ideen = [{ id: 'i1', text: 'MFA nach Handywechsel', erstellt: '2026-12-10' }, { id: 'i2', text: 'Updates nie am Freitag', erstellt: '2026-12-11' }];
  const r = await ablauf.wochenstart(umfeld(), {});
  expect(r.status).toBe(200);
  const body = r.body as { entwuerfe: { id: string; geplant: string | null }[]; schon: boolean };
  expect(body.entwuerfe).toHaveLength(2);
  // 18.12.2026 ist ein Freitag: die nächsten guten Tage sind Dienstag und Mittwoch
  expect(body.entwuerfe.map((e) => e.geplant)).toEqual(['2026-12-22', '2026-12-23']);
  expect(zustand.entwuerfe.map((e) => e.autopilot)).toEqual(['2026-12-14', '2026-12-14']);
  expect(zustand.ideen.every((i) => i.verwendet === '2026-12-18')).toBe(true);
  expect(zustand.posts).toBe(2);
  expect(zustand.kiAufrufe.every((a) => !a.websuche)).toBe(true);
  const nochmal = await ablauf.wochenstart(umfeld(), {});
  expect(nochmal.body).toMatchObject({ schon: true });
  expect(zustand.posts).toBe(2);
});

test('Wochenstart ohne Ideen sucht zuerst die Themen der Woche und schreibt dazu', async () => {
  zustand.kiAntwort = (prompt) => (prompt.includes('"varianten"') ? DREI
    : JSON.stringify({ themen: [{ rubrik: 'Sicherheit', titel: 'Neue Lücke', warum: 'betrifft viele', quelle_titel: 'Quelle', quelle_url: 'https://example.com/' }] }));
  const r = await ablauf.wochenstart(umfeld(), {});
  expect(r.status).toBe(200);
  expect((r.body as { entwuerfe: unknown[] }).entwuerfe).toHaveLength(1);
  expect(zustand.kiAufrufe[0].websuche).toBe(true);
  expect(zustand.entwuerfe[0].quelle).toEqual({ titel: 'Quelle', url: 'https://example.com/' });
});

test('Wochenstart hält das Monatslimit ein', async () => {
  zustand.ideen = [{ id: 'i1', text: 'eins', erstellt: '2026-12-10' }, { id: 'i2', text: 'zwei', erstellt: '2026-12-11' }];
  zustand.limit = 1;
  const r = await ablauf.wochenstart(umfeld(), {});
  expect((r.body as { entwuerfe: unknown[] }).entwuerfe).toHaveLength(1);
  expect(zustand.ideen.filter((i) => i.verwendet)).toHaveLength(1);
  zustand.entwuerfe = [];
  zustand.limit = 0;
  expect((await ablauf.wochenstart(umfeld(), {})).status).toBe(402);
});

// ---------- Fünfte Prüfung vom 28.12.2026 ----------
const themenAntwort = (n: number) => (prompt: string) => (prompt.includes('"varianten"') ? DREI
  : JSON.stringify({ themen: Array.from({ length: n }, (_, i) => ({ rubrik: 'x', titel: `Thema ${i + 1}`, warum: 'w', quelle_titel: 'q', quelle_url: 'https://example.com/' + (i || '') })) }));

test('Autopilot läuft von selbst nur einmal pro Woche, auch wenn die Entwürfe gelöscht sind', async () => {
  zustand.ideen = [1, 2, 3, 4].map((n) => ({ id: 'i' + n, text: 'Idee ' + n, erstellt: '2026-12-1' + n }));
  expect((await ablauf.wochenstart(umfeld(), { automatisch: true })).body).toMatchObject({ schon: false });
  zustand.entwuerfe = [];
  const aufrufe = zustand.kiAufrufe.length;
  expect((await ablauf.wochenstart(umfeld(), { automatisch: true })).body).toMatchObject({ entwuerfe: [], schon: true });
  expect(zustand.kiAufrufe.length).toBe(aufrufe);
  // Von Hand geht es weiterhin
  expect((await ablauf.wochenstart(umfeld(), {})).body).toMatchObject({ schon: false });
});

test('zwei Fenster gleichzeitig: der Autopilot schreibt nur zwei Entwürfe', async () => {
  zustand.ideen = [1, 2, 3, 4].map((n) => ({ id: 'i' + n, text: 'Idee ' + n, erstellt: '2026-12-1' + n }));
  await Promise.all([ablauf.wochenstart(umfeld(), { automatisch: true }), ablauf.wochenstart(umfeld(), { automatisch: true })]);
  expect(zustand.entwuerfe).toHaveLength(2);
});

test('scheitert der Autopilot, sagt er, wie es weitergeht, und versucht es nicht von selbst wieder', async () => {
  zustand.kiAntwort = 'kein JSON';
  const r = await ablauf.wochenstart(umfeld(), { automatisch: true });
  expect(r.status).toBe(502);
  expect((r.body as { meldung: string }).meldung).toContain('Zwei Entwürfe vorbereiten');
  const aufrufe = zustand.kiAufrufe.length;
  await ablauf.wochenstart(umfeld(), { automatisch: true });
  expect(zustand.kiAufrufe.length).toBe(aufrufe);
});

test('ohne Budget beginnt der Autopilot nicht und verbraucht seinen Lauf nicht', async () => {
  zustand.budgetErreicht = true;
  expect((await ablauf.wochenstart(umfeld(), { automatisch: true })).status).toBe(402);
  expect(zustand.autopilotLaeufe.size).toBe(0);
});

test('zwei Kollegen ohne Ideen bekommen verschiedene Themen', async () => {
  zustand.kiQuellen = ['https://example.com/', 'https://example.com/1', 'https://example.com/2'];
  zustand.kiAntwort = themenAntwort(3);
  await ablauf.wochenstart(umfeld(), {});
  expect(zustand.entwuerfe.map((e) => e.titel)).toEqual(['Thema 1', 'Thema 2']);
  zustand.entwuerfe = [];
  await ablauf.wochenstart(umfeld(), {});
  expect(zustand.entwuerfe.map((e) => e.titel)).toEqual(['Thema 3']);
});

test('Überarbeiten kennt Angebot und Stilvorlage', async () => {
  zustand.einstellungen = { angebote: 'Checkliste', kontaktStichwort: 'CHECK' };
  await ablauf.post(umfeld(), { ...eingabe, ziel: 'Anfragen gewinnen', angebot: 'Checkliste' });
  zustand.kiAntwort = 'Kürzerer Text';
  const r = await ablauf.ueberarbeiten(umfeld(), { entwurfId: 'e1', variante: 0, wunsch: 'Kürzer' });
  for await (const teil of r.strom!) void teil;
  const prompt = zustand.kiAufrufe.at(-1)!.prompt;
  expect(prompt).toContain('«CHECK»');
  expect(prompt).toContain('kurz und trocken');
});
