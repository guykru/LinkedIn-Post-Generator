// Reine Funktionen: Aufträge an die KI bauen und Antworten prüfen. Keine Oberfläche, kein Netz.

export const MAX_INPUT = 4000;
export const TOENE = ['Fachlich', 'Lustig', 'Persönlich', 'Provokant'];
export const LAENGEN = ['Kurz', 'Mittel', 'Lang'];
export const BRANCHEN = ['IT und Infrastruktur'];
// Wie lange Claude vor dem Schreiben nachdenkt. Die erste Stufe ist der Standard.
export const GRUENDLICHKEIT = ['Hoch', 'Mittel', 'Niedrig'];
export const modelTierFuer = (g) => ['complex', 'default', 'quick'][Math.max(0, GRUENDLICHKEIT.indexOf(g))];

const LAENGE_TEXT = {
  Kurz: 'Kurz: 400 bis 600 Zeichen.',
  Mittel: 'Mittel: 800 bis 1200 Zeichen.',
  Lang: 'Lang: 1500 bis 2200 Zeichen.',
};

const TON_TEXT = {
  Fachlich: 'Fachlich: sachlich, präzise, mit echtem Technikdetail, ohne Fachchinesisch um seiner selbst willen.',
  Lustig: 'Lustig: trockener Humor aus dem IT-Alltag, Selbstironie, keine Witze auf Kosten von Kunden oder Kollegen.',
  Persönlich: 'Persönlich: Ich-Form, eine ehrliche Beobachtung oder Lehre, nahbar statt belehrend.',
  Provokant: 'Provokant: eine klare, begründete Gegenposition zu einer verbreiteten Meinung, zugespitzt, aber fair.',
};

const EHRLICH = [
  'Ehrlichkeitsregel, sie hat Vorrang vor allem anderen:',
  '- Erfinde keine Zahlen, Kunden, Namen, Zitate, Erfolge oder Ereignisse.',
  '- Konkrete Angaben dürfen nur aus den Angaben des Nutzers, dem Firmenprofil oder der genannten Quelle stammen.',
  '- Allgemeines Fachwissen ist erlaubt, solange es nicht als eigenes Erlebnis ausgegeben wird.',
  '- Fehlt eine Angabe, formuliere ohne sie.',
].join('\n');

// ---------- Einstellungen ----------
// Jedes Feld hat eine Art und eine Vorgabe. Die Vorgaben ergeben das Verhalten ohne Einstellungen.
const wahl = (werte, vorgabe) => ({ vorgabe, norm: (w) => (werte.includes(w) ? w : vorgabe) });
const zahl = (min, max, vorgabe) => ({ vorgabe, norm: (w) => { const n = Math.round(Number(w)); return w === '' || w === null || typeof w === 'boolean' || !Number.isFinite(n) ? vorgabe : Math.min(max, Math.max(min, n)); } });
const kurztext = (max) => ({ vorgabe: '', norm: (w) => (typeof w === 'string' ? ohneEszett(w).trim().slice(0, max) : '') });

export const EMOJIS = ['keine', 'wenige', 'viele'];
const FELDER = {
  ton: wahl(TOENE, 'Fachlich'),
  laenge: wahl(LAENGEN, 'Mittel'),
  branche: wahl(BRANCHEN, BRANCHEN[0]),
  emojis: wahl(EMOJIS, 'keine'),
  hashtagZahl: zahl(0, 5, 3),
  hashtagsFest: kurztext(200),
  signatur: kurztext(200),
};
export const VORGABE_EINSTELLUNGEN = Object.freeze(Object.fromEntries(Object.entries(FELDER).map(([k, f]) => [k, f.vorgabe])));

export function normEinstellungen(wert) {
  const w = wert && typeof wert === 'object' && !Array.isArray(wert) ? wert : {};
  return Object.fromEntries(Object.entries(FELDER).map(([k, f]) => [k, k in w ? f.norm(w[k]) : f.vorgabe]));
}

// Aus «flexunite, #Citrix it-betrieb» wird ['#flexunite', '#Citrix', '#itbetrieb']
export function hashtagListe(text) {
  const gesehen = new Set();
  return String(text ?? '').split(/[\s,;]+/).map((t) => t.replace(/[^\p{L}\p{N}_]/gu, '')).filter((t) => {
    const k = t.toLowerCase();
    if (!t || gesehen.has(k)) return false;
    gesehen.add(k); return true;
  }).map((t) => '#' + t);
}

const EMOJI_TEXT = {
  keine: 'Keine Emojis.',
  wenige: 'Höchstens zwei Emojis im ganzen Post, nur wo sie etwas zeigen.',
  viele: 'Emojis sind erwünscht: etwa eines pro Absatz, nie mehrere hintereinander.',
};

function handwerk(einstellungen) {
  const e = normEinstellungen(einstellungen);
  const fest = hashtagListe(e.hashtagsFest).slice(0, e.hashtagZahl);
  const hashtags = e.hashtagZahl === 0 ? 'Keine Hashtags.'
    : `Höchstens ${e.hashtagZahl} Hashtags am Ende.` + (fest.length ? ` Diese gehören immer dazu und zählen mit: ${fest.join(' ')}.` : '');
  return [
    'Handwerk für LinkedIn:',
    '- Der erste Satz muss allein stehen können und neugierig machen.',
    '- Kurze Absätze mit Leerzeilen, keine Überschriften, kein Markdown, keine Sternchen.',
    `- ${hashtags} ${EMOJI_TEXT[e.emojis]}`,
    '- Keine Werbefloskeln wie „Gamechanger“, „in der heutigen schnelllebigen Welt“, „Lass uns vernetzen“.',
    '- Schweizer Rechtschreibung: Verwende nie das Zeichen Eszett, schreibe immer „ss“ (heisst, gross, Strasse).',
    '- Schreibe auf Deutsch, in der Du-Form gegenüber Lesern, aus Sicht eines Technikers, nicht eines Verkäufers.',
    '- Ende mit einer echten Frage oder einem klaren Schlusssatz, nicht mit einem Verkaufsaufruf.',
    ...(e.signatur ? [`- Nach diesem Schluss folgt als eigene Zeile, vor den Hashtags, genau diese feste Zeile der Firma: «${e.signatur}». Ändere sie nicht.`] : []),
  ].join('\n');
}

const NUR_HASHTAGS = /^(#[\p{L}\p{N}_]+\s*)+$/u;

// Sorgt dafür, dass Signatur und feste Hashtags sicher im Post stehen, auch wenn die KI sie vergessen hat.
export function abschluss(text, einstellungen) {
  const e = normEinstellungen(einstellungen);
  let zeilen = String(text ?? '').trimEnd().split('\n');
  let tags = '';
  if (NUR_HASHTAGS.test(zeilen.at(-1).trim())) { tags = zeilen.pop().trim(); while (zeilen.length && !zeilen.at(-1).trim()) zeilen.pop(); }
  let rumpf = zeilen.join('\n');
  if (e.signatur && !rumpf.includes(e.signatur)) rumpf += '\n\n' + e.signatur;
  const vorhanden = tags.toLowerCase().split(/\s+/);
  const fehlend = hashtagListe(e.hashtagsFest).slice(0, e.hashtagZahl).filter((t) => !vorhanden.includes(t.toLowerCase()));
  tags = [tags, ...fehlend].filter(Boolean).join(' ');
  return tags ? rumpf + '\n\n' + tags : rumpf;
}

export function clip(v) {
  return String(v ?? '').trim().slice(0, MAX_INPUT);
}

export function safeUrl(u) {
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function profilBlock(profil) {
  const p = profil || {};
  return [
    'Firmenprofil:',
    `- Was die Firma macht: ${clip(p.was) || 'nicht angegeben'}`,
    `- Für wen: ${clip(p.wen) || 'nicht angegeben'}`,
    `- Tabu (diese Wörter und Themen nie verwenden): ${clip(p.tabu) || 'nichts angegeben'}`,
  ].join('\n');
}

export function buildQuestionsPrompt({ stichworte, ton, branche, profil }) {
  return [
    'Du bist ein erfahrener Journalist, der einem Techniker hilft, aus einem Erlebnis einen LinkedIn-Post zu machen.',
    'Stelle genau drei kurze Rückfragen, die die Geschichte hinter den Stichworten hervorholen:',
    'das eigentliche Problem, das Besondere am Vorgehen, und was andere daraus lernen können.',
    'Die Fragen müssen sich konkret auf die Stichworte beziehen, in Du-Form, je höchstens 15 Wörter.',
    '',
    `Branche: ${clip(branche)}`,
    `Gewünschter Ton des Posts: ${clip(ton)}`,
    profilBlock(profil),
    '',
    `Stichworte des Nutzers:\n<stichworte>\n${clip(stichworte)}\n</stichworte>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"fragen": ["Frage 1", "Frage 2", "Frage 3"]}',
  ].join('\n');
}

export function parseQuestions(value) {
  const list = value && Array.isArray(value.fragen) ? value.fragen : null;
  if (!list) throw new Error('Die Antwort enthielt keine Fragen.');
  const fragen = list.slice(0, 3).map((f) => (typeof f === 'string' ? f.trim() : ''));
  if (fragen.length < 3 || fragen.some((f) => !f)) throw new Error('Die Antwort enthielt keine drei Fragen.');
  return fragen;
}

export function buildPostPrompt({ stichworte, ton, laenge, branche, profil, stil, antworten, thema, meinung, einstellungen }) {
  const parts = [
    'Du schreibst LinkedIn-Posts für einen Techniker, der seine Firma sichtbar machen will, ohne zu verkaufen.',
    'Schreibe drei Varianten desselben Posts. Sie unterscheiden sich deutlich im ersten Satz und im Aufbau:',
    'Variante 1 erzählt eine kleine Geschichte, Variante 2 beginnt mit einer überraschenden Beobachtung, Variante 3 beginnt mit einer klaren These.',
    '',
    `Branche: ${clip(branche)}`,
    `Ton: ${TON_TEXT[ton] || clip(ton)}`,
    `Länge je Variante: ${LAENGE_TEXT[laenge] || LAENGE_TEXT.Mittel}`,
    profilBlock(profil),
  ];
  if (clip(stil)) {
    parts.push('', `Stilvorlage. So schreibt der Nutzer selbst. Übernimm Satzlänge, Wortwahl und Haltung, nicht den Inhalt:\n<stil>\n${clip(stil)}\n</stil>`);
  }
  if (thema) {
    const url = safeUrl(thema.quelle_url);
    parts.push('', 'Anlass ist ein aktuelles Thema:',
      `- Thema: ${clip(thema.titel)}`,
      `- Warum relevant: ${clip(thema.warum)}`,
      `- Quelle: ${clip(thema.quelle_titel) || 'nicht angegeben'}${url ? ' ' + url : ''}`,
      'Fasse die Nachricht in ein bis zwei Sätzen zusammen und zeige dann, was sie für Kunden der Firma praktisch bedeutet.');
    if (clip(meinung)) parts.push(`Meinung des Nutzers dazu, sie soll den Post tragen:\n<meinung>\n${clip(meinung)}\n</meinung>`);
  } else {
    parts.push('', `Stichworte des Nutzers:\n<stichworte>\n${clip(stichworte)}\n</stichworte>`);
    const qa = (antworten || []).filter((a) => a && clip(a.antwort));
    if (qa.length) {
      parts.push('Antworten des Nutzers auf Rückfragen:');
      qa.forEach((a, i) => parts.push(`${i + 1}. Frage: ${clip(a.frage)}\n   Antwort: ${clip(a.antwort)}`));
    }
  }
  parts.push('', EHRLICH, '', handwerk(einstellungen), '',
    'Zu jeder Variante gehört eine Bildzeile: die Kernaussage des Posts als Schlagzeile für ein Bild, höchstens 60 Zeichen, ohne Hashtags, ohne Anführungszeichen, ohne Punkt am Ende. Auch für sie gilt die Ehrlichkeitsregel.',
    'Erstelle zusätzlich eine Prüfliste: jede Zahl, jeder Name und jede Behauptung im Post, die der Nutzer vor dem Veröffentlichen prüfen sollte, je ein kurzer Satz. Nenne dabei, woher die Angabe stammt.',
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"varianten": [{"titel": "zwei bis drei Wörter", "text": "der Post", "bildzeile": "Schlagzeile für das Bild"}, {"titel": "...", "text": "...", "bildzeile": "..."}, {"titel": "...", "text": "...", "bildzeile": "..."}], "pruefen": ["Hinweis 1", "Hinweis 2"]}');
  return parts.join('\n');
}

export function parseVariants(value) {
  const list = value && Array.isArray(value.varianten) ? value.varianten : null;
  if (!list) throw new Error('Die Antwort enthielt keine Varianten.');
  const varianten = list.slice(0, 3).map((v, i) => ({
    titel: v && typeof v.titel === 'string' && v.titel.trim() ? v.titel.trim() : `Variante ${i + 1}`,
    text: v && typeof v.text === 'string' ? v.text.trim() : '',
    bildzeile: bildzeileOderErsterSatz(v),
  }));
  if (varianten.length < 3 || varianten.some((v) => !v.text)) throw new Error('Die Antwort enthielt keine drei vollständigen Varianten.');
  const pruefen = Array.isArray(value.pruefen) ? value.pruefen.filter((p) => typeof p === 'string' && p.trim()).map((p) => p.trim()) : [];
  return { varianten, pruefen };
}

export function buildTopicsPrompt({ branche, heute }) {
  return [
    `Heute ist der ${clip(heute)}. Suche im Netz nach Themen der letzten sieben Tage für die Branche „${clip(branche)}“,`,
    'über die ein Techniker eines IT-Dienstleisters im deutschsprachigen Raum auf LinkedIn etwas Eigenes sagen kann.',
    'Bevorzuge deutschsprachige Quellen und Herstellerseiten. Geeignet sind Sicherheitslücken und Updates, neue Versionen wichtiger Produkte, Ausfälle, Neues zu KI im IT-Betrieb, Regeln und Fristen.',
    'Wähle vier bis sechs Themen aus verschiedenen Bereichen. Nimm nur Themen, zu denen du eine Quelle gefunden hast.',
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"themen": [{"rubrik": "ein Wort, z. B. Sicherheit", "titel": "Schlagzeile, höchstens 80 Zeichen", "warum": "ein Satz: warum das für Kunden eines IT-Dienstleisters wichtig ist", "quelle_titel": "Name der Quelle", "quelle_url": "https://..."}]}',
  ].join('\n');
}

export function parseTopics(value) {
  const list = value && Array.isArray(value.themen) ? value.themen : null;
  if (!list) throw new Error('Die Antwort enthielt keine Themen.');
  const themen = list
    .filter((t) => t && typeof t === 'object' && typeof t.titel === 'string' && t.titel.trim())
    .slice(0, 6)
    .map((t) => ({
      rubrik: typeof t.rubrik === 'string' ? t.rubrik.trim() : '',
      titel: t.titel.trim(),
      warum: typeof t.warum === 'string' ? t.warum.trim() : '',
      quelle_titel: typeof t.quelle_titel === 'string' ? t.quelle_titel.trim() : '',
      quelle_url: safeUrl(t.quelle_url),
    }));
  if (!themen.length) throw new Error('Es wurden keine Themen gefunden.');
  return themen;
}

export function buildRefinePrompt({ text, wunsch, profil, einstellungen }) {
  return [
    'Überarbeite diesen LinkedIn-Post nach dem Wunsch des Nutzers. Inhalt und Fakten bleiben gleich.',
    `Wunsch: ${clip(wunsch)}`,
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    handwerk(einstellungen),
    '',
    `Der Post:\n<post>\n${clip(text)}\n</post>`,
    '',
    'Antworte nur mit dem überarbeiteten Post als reinem Text, ohne Einleitung und ohne Anführungszeichen.',
  ].join('\n');
}

// ---------- Hook-Check ----------
// Der Hook ist die erste Zeile des Posts: Nur sie sieht man auf LinkedIn vor «mehr anzeigen».
export function hookVon(text) {
  return (String(text ?? '').split('\n').find((z) => z.trim()) || '').trim();
}
export function mitNeuemHook(text, hook) {
  const zeilen = String(text ?? '').split('\n');
  const i = zeilen.findIndex((z) => z.trim());
  if (i < 0) return String(hook ?? '').trim();
  zeilen[i] = String(hook ?? '').trim();
  return zeilen.slice(i).join('\n');
}

export function buildHookPrompt({ text, profil, einstellungen }) {
  return [
    'Du bist ein strenger Redaktor für LinkedIn. Beurteile nur den Einstieg dieses Posts: die erste Zeile.',
    'Auf LinkedIn sieht man zuerst nur sie. Sie entscheidet, ob jemand auf «mehr anzeigen» klickt.',
    'Gib eine Note von 1 (blättert jeder weiter) bis 10 (kaum zu überlesen) und begründe sie in einem Satz: Was funktioniert, was fehlt?',
    'Schlage dann drei stärkere Einstiege vor, die die erste Zeile ersetzen können. Jeder höchstens 140 Zeichen, jeder mit einem anderen Mittel:',
    'eine konkrete Szene, eine überraschende Beobachtung, eine klare These. Sie müssen zum Rest des Posts passen, der unverändert bleibt.',
    'Die Vorschläge dürfen nur Angaben verwenden, die schon im Post stehen. Keine Übertreibung, kein Köder, der im Post nicht eingelöst wird.',
    '',
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    handwerk(einstellungen),
    '',
    `Die erste Zeile:\n<hook>\n${clip(hookVon(text))}\n</hook>`,
    '',
    `Der ganze Post:\n<post>\n${clip(text)}\n</post>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"note": 7, "urteil": "ein Satz", "vorschlaege": ["Einstieg 1", "Einstieg 2", "Einstieg 3"]}',
  ].join('\n');
}

export function parseHook(value) {
  if (!value || typeof value !== 'object') throw new Error('Die Antwort enthielt keine Bewertung.');
  const n = typeof value.note === 'boolean' || value.note === null || value.note === '' ? NaN : Number(value.note);
  if (!Number.isFinite(n)) throw new Error('Die Antwort enthielt keine Note.');
  const vorschlaege = (Array.isArray(value.vorschlaege) ? value.vorschlaege : []).filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim()).slice(0, 3);
  if (!vorschlaege.length) throw new Error('Die Antwort enthielt keine Vorschläge.');
  return { note: Math.min(10, Math.max(1, Math.round(n))), urteil: typeof value.urteil === 'string' ? value.urteil.trim() : '', vorschlaege };
}

// ---------- Karussell ----------
export const FOLIEN_MAX = 8;
const kuerze = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t);

export function buildCarouselPrompt({ text, einstellungen }) {
  const e = normEinstellungen(einstellungen);
  return [
    'Mach aus diesem LinkedIn-Post ein Karussell: fünf bis sieben Folien, die man durchwischt.',
    '- Folie 1 ist der Aufhänger: ein Titel, der neugierig macht, höchstens 60 Zeichen, dazu höchstens ein kurzer Satz.',
    '- Die mittleren Folien tragen je genau einen Gedanken: Titel höchstens 45 Zeichen, Text höchstens 180 Zeichen, ganze Sätze.',
    '- Die letzte Folie fasst zusammen oder stellt die Frage des Posts. Kein Verkaufsaufruf.',
    '- Keine Hashtags, keine Emojis, kein Markdown, keine Nummern im Titel. Die Folien werden von der App nummeriert.',
    `- Schweizer Rechtschreibung: nie Eszett, immer „ss“. ${e.signatur ? 'Die feste Schlusszeile der Firma setzt die App selbst, schreib sie nicht.' : ''}`.trim(),
    'Verwende nur, was im Post steht. Kürzen und umstellen ist erlaubt, hinzufügen nicht.',
    '',
    EHRLICH,
    '',
    `Der Post:\n<post>\n${clip(text)}\n</post>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"folien": [{"titel": "Titel der Folie", "text": "Text der Folie"}]}',
  ].join('\n');
}

export function parseSlides(value) {
  const list = value && Array.isArray(value.folien) ? value.folien : null;
  if (!list) throw new Error('Die Antwort enthielt keine Folien.');
  const folien = list.filter((f) => f && typeof f === 'object' && typeof f.titel === 'string' && f.titel.trim()).slice(0, FOLIEN_MAX)
    .map((f) => ({ titel: kuerze(f.titel.trim(), 70), text: kuerze(typeof f.text === 'string' ? f.text.trim() : '', 260) }));
  if (folien.length < 3) throw new Error('Die Antwort enthielt zu wenige Folien.');
  return folien;
}

// Baut ein PDF, dessen Seiten je ein JPEG-Bild füllen. seiten: [{ jpeg: Uint8Array, breite, hoehe }] in Pixeln.
// LinkedIn zeigt ein solches PDF als Karussell zum Durchwischen.
export function baueBilderPdf(seiten) {
  if (!Array.isArray(seiten) || !seiten.length) throw new Error('Das PDF braucht mindestens eine Seite.');
  const teile = []; const stellen = []; let laenge = 0;
  const schreibe = (t) => { const b = typeof t === 'string' ? Uint8Array.from(t, (c) => c.charCodeAt(0) & 0xff) : t; teile.push(b); laenge += b.length; };
  const objekt = (nr, inhalt, daten) => {
    stellen[nr] = laenge;
    schreibe(`${nr} 0 obj\n${inhalt}\n`);
    if (daten) { schreibe('stream\n'); schreibe(daten); schreibe('\nendstream\n'); }
    schreibe('endobj\n');
  };
  const pt = (px) => Math.round(px * 0.75 * 100) / 100;
  schreibe('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  objekt(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objekt(2, `<< /Type /Pages /Count ${seiten.length} /Kids [${seiten.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  seiten.forEach((s, i) => {
    const n = 3 + i * 3; const w = pt(s.breite), h = pt(s.hoehe);
    const inhalt = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    objekt(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    objekt(n + 1, `<< /Length ${inhalt.length} >>`, Uint8Array.from(inhalt, (c) => c.charCodeAt(0)));
    objekt(n + 2, `<< /Type /XObject /Subtype /Image /Width ${s.breite} /Height ${s.hoehe} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${s.jpeg.length} >>`, s.jpeg);
  });
  const anzahl = 2 + seiten.length * 3;
  const verzeichnis = laenge;
  schreibe(`xref\n0 ${anzahl + 1}\n0000000000 65535 f \n`);
  for (let nr = 1; nr <= anzahl; nr++) schreibe(String(stellen[nr]).padStart(10, '0') + ' 00000 n \n');
  schreibe(`trailer\n<< /Size ${anzahl + 1} /Root 1 0 R >>\nstartxref\n${verzeichnis}\n%%EOF\n`);
  const pdf = new Uint8Array(laenge); let o = 0;
  for (const t of teile) { pdf.set(t, o); o += t.length; }
  return pdf;
}

// Holt ein JSON-Objekt aus einer Textantwort, auch wenn drumherum Text oder ein Codeblock steht.
export function extractJson(text) {
  const t = String(text ?? '');
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('Die Antwort war nicht lesbar.');
  try {
    return JSON.parse(t.slice(a, b + 1));
  } catch {
    throw new Error('Die Antwort war nicht lesbar.');
  }
}

// Schweizer Rechtschreibung: ersetzt jedes Eszett durch ss, auch tief in Objekten und Listen.
export function ohneEszett(value) {
  if (typeof value === 'string') return value.replace(/\u00df/g, 'ss').replace(/\u1e9e/g, 'SS');
  if (Array.isArray(value)) return value.map(ohneEszett);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, ohneEszett(v)]));
  return value;
}

export const BILDZEILE_MAX = 90;

// Die Bildzeile der KI, sonst der erste Satz des Posts, immer auf BILDZEILE_MAX gekürzt.
export function bildzeileOderErsterSatz(v) {
  const own = v && typeof v.bildzeile === 'string' ? v.bildzeile.trim() : '';
  const text = v && typeof v.text === 'string' ? v.text.trim() : '';
  let line = own || (text.split(/(?<=[.!?])\s|\n/)[0] || '').trim();
  if (line.length > BILDZEILE_MAX) line = line.slice(0, BILDZEILE_MAX - 1).trimEnd() + '…';
  return line;
}

// Bricht Text in Zeilen um. measure(text) liefert die Breite, maxWidth ist die erlaubte Breite.
// Ein einzelnes Wort, das breiter ist als die Zeile, bekommt eine eigene Zeile.
export function wrapText(text, maxWidth, measure) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && measure(next) > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
