// Reine Funktionen: Aufträge an die KI bauen und Antworten prüfen. Keine Oberfläche, kein Netz.

export const MAX_INPUT = 4000;
// Fertige Posts dürfen länger sein als Eingaben: Zweisprachig kommen gut 4400 Zeichen zusammen.
export const POST_MAX = 8000;
export const LINKEDIN_MAX = 3000; // mehr Zeichen nimmt LinkedIn pro Beitrag nicht an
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

// Posts sollen klingen, als hätte sie der Techniker selbst geschrieben. Diese Liste nennt, woran man Maschinentext erkennt.
const NATUERLICH = [
  'Schreibe wie ein Mensch, der an seinem Schreibtisch kurz erzählt, was war. Nicht wie eine Maschine und nicht wie eine Werbeabteilung:',
  '- Kein Gedankenstrich als Satzzeichen. Nimm Punkt, Komma oder Doppelpunkt.',
  '- Keine Dreierlisten aus Gewohnheit („schnell, sicher und zuverlässig“). Nenne so viele Punkte, wie es wirklich sind, auch wenn es zwei oder vier sind.',
  '- Wechselnde Satzlängen: Ein kurzer Satz darf neben einem langen stehen. Nicht jeder Absatz gleich lang, nicht jeder Satz gleich gebaut.',
  '- Keine Muster wie „Es ist nicht nur X, sondern auch Y“, „Die Wahrheit?“, „Das Ergebnis?“, „Fazit:“, „Hier sind drei Dinge“, „Lasst uns eintauchen“.',
  '- Keine Emojis als Aufzählungszeichen, keine Pfeile, keine Wörter in Grossbuchstaben zur Betonung.',
  '- Keine übertriebene Begeisterung („unglaublich“, „begeistert“, „stolz verkünden“), keine Lebensweisheit am Schluss, die auf jeden Post passen würde.',
  '- Konkret statt allgemein: Verwende die Einzelheiten aus den Angaben des Nutzers (Uhrzeit, Gerät, Zahl, Wortlaut), wo es welche gibt. Fehlen sie, bleib schlicht, statt sie durch Floskeln zu ersetzen.',
  '- Kleine Unebenheiten sind erlaubt: ein angefangener Gedanke, ein „ehrlich gesagt“, ein Satz, der mit „Und“ beginnt. Aber nur, wenn es zum Ton passt.',
].join('\n');

// ---------- Einstellungen ----------
// Jedes Feld hat eine Art und eine Vorgabe. Die Vorgaben ergeben das Verhalten ohne Einstellungen.
const wahl = (werte, vorgabe) => ({ vorgabe, norm: (w) => (werte.includes(w) ? w : vorgabe) });
const zahl = (min, max, vorgabe) => ({ vorgabe, norm: (w) => { const n = Math.round(Number(w)); return w === '' || w === null || typeof w === 'boolean' || !Number.isFinite(n) ? vorgabe : Math.min(max, Math.max(min, n)); } });
const kurztext = (max) => ({ vorgabe: '', norm: (w) => (typeof w === 'string' ? ohneEszett(w).trim().slice(0, max) : '') });

const farbe = (vorgabe) => ({ vorgabe, norm: (w) => (typeof w === 'string' && /^#[0-9a-f]{6}$/i.test(w) ? w : vorgabe) });

export const EMOJIS = ['keine', 'wenige', 'viele'];
export const SPRACHEN = ['Deutsch', 'Englisch', 'Beides'];
export const ANREDEN = ['Du', 'Sie'];
export const LOGO_POSITIONEN = ['oben links', 'oben rechts', 'unten links', 'unten rechts'];
export const BILD_SCHRIFTEN = ['Schibsted Grotesk', 'Serif', 'Mono'];
export const KONTAKTWEGE = ['Kommentar-Stichwort', 'Direktnachricht', 'Buchungslink', 'E-Mail'];
export const ZIELE = ['Sichtbarkeit', 'Anfragen gewinnen'];
// Themensäulen für den Themen-Mix im Kalender
export const SAEULEN = ['Fachwissen', 'Hinter den Kulissen', 'Persönlich', 'Angebot'];
const langtext = (max) => ({ vorgabe: '', norm: (w) => (typeof w === 'string' ? ohneEszett(w).replace(/\r/g, '').trim().slice(0, max) : '') });
const FELDER = {
  ton: wahl(TOENE, 'Fachlich'),
  laenge: wahl(LAENGEN, 'Mittel'),
  branche: wahl(BRANCHEN, BRANCHEN[0]),
  emojis: wahl(EMOJIS, 'keine'),
  hashtagZahl: zahl(0, 5, 3),
  hashtagsFest: kurztext(200),
  signatur: kurztext(200),
  sprache: wahl(SPRACHEN, 'Deutsch'),
  anrede: wahl(ANREDEN, 'Du'),
  verboten: kurztext(400),
  lieblinge: kurztext(400),
  bildAkzent: farbe('#8FDC3C'),
  bildGrund: farbe('#050705'),
  bildLogo: wahl(LOGO_POSITIONEN, 'oben links'),
  bildSchrift: wahl(BILD_SCHRIFTEN, 'Schibsted Grotesk'),
  serien: langtext(600),
  angebote: langtext(800),
  kontaktweg: wahl(KONTAKTWEGE, 'Kommentar-Stichwort'),
  kontaktStichwort: kurztext(20),
  kontaktAdresse: kurztext(200),
  autopilot: wahl(['aus', 'an'], 'aus'),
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

const begriffe = (text) => String(text ?? '').split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean);

// Welche gesperrten Wörter trotz Auftrag im Text stehen. Ein Wort zählt am Wortanfang und mit höchstens zwei
// Buchstaben Endung («Synergien», «Arten»), aber nicht als Teil eines anderen Worts: «Art» meldet «Artikel» nicht.
const alsMuster = (b) => b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function findeVerbotene(text, verboten) {
  const t = String(text ?? '');
  return begriffe(verboten).filter((b) => new RegExp(`(?<![\\p{L}\\p{N}])${alsMuster(b)}\\p{L}{0,2}(?![\\p{L}\\p{N}])`, 'iu').test(t));
}

// Heutiges Datum als JJJJ-MM-TT in der Ortszeit des Geräts. toISOString() gäbe die Weltzeit,
// dann zeigte der Kalender in der Schweiz bis 1 Uhr (im Sommer 2 Uhr) noch den Vortag.
export function lokalerTag(datum = new Date()) {
  return datum.getFullYear() + '-' + String(datum.getMonth() + 1).padStart(2, '0') + '-' + String(datum.getDate()).padStart(2, '0');
}

function spracheZeile(e) {
  const sicht = 'aus Sicht eines Technikers, nicht eines Verkäufers';
  if (e.sprache === 'Englisch') return `- Schreibe den Post auf Englisch, in schlichtem, natürlichem Englisch, ${sicht}. Titel und Prüfliste bleiben auf Deutsch.`;
  const deutsch = `in der ${e.anrede}-Form gegenüber Lesern, ${sicht}`;
  if (e.sprache === 'Beides') return `- Schreibe jeden Post zweisprachig: zuerst vollständig auf Deutsch, ${deutsch}, dann eine Zeile nur mit „English version:“, dann denselben Post auf Englisch. Die Längenvorgabe gilt je Sprache, beide Sprachen zusammen höchstens 2800 Zeichen, weil LinkedIn nicht mehr annimmt. Hashtags stehen nur einmal ganz am Ende.`;
  return `- Schreibe auf Deutsch, ${deutsch}.`;
}

function handwerk(einstellungen, anfragen = false) {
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
    spracheZeile(e),
    anfragen ? '- Ende mit dem einen Aufruf, der unter «Ziel dieses Posts» beschrieben ist, und mit nichts sonst.' : '- Ende mit einer echten Frage oder einem klaren Schlusssatz, nicht mit einem Verkaufsaufruf.',
    ...(e.verboten ? [`- Diese Wörter und Wendungen kommen nie vor: ${begriffe(e.verboten).join(', ')}.`] : []),
    ...(e.lieblinge ? [`- Diese Begriffe verwendet die Firma gern. Nutze sie, wo sie von selbst passen, nie erzwungen: ${begriffe(e.lieblinge).join(', ')}.`] : []),
    ...(e.signatur ? [`- Nach diesem Schluss folgt als eigene Zeile, vor den Hashtags, genau diese feste Zeile der Firma: «${e.signatur}». Ändere sie nicht.`] : []),
  ].join('\n');
}

const NUR_HASHTAGS = /^(#[\p{L}\p{N}_]+\s*)+$/u;

// Hashtags direkt nach dem Satzende der letzten Textzeile, z. B. «Wie macht ihr das? #Citrix #IT»
const HASHTAGS_AM_ZEILENENDE = /^(.*[.!?…»“")])\s+((?:#[\p{L}\p{N}_]+\s*)+)$/u;

// Sorgt dafür, dass Signatur und feste Hashtags sicher im Post stehen, auch wenn die KI sie vergessen hat.
// Hashtags der KI werden eingesammelt, wo immer sie am Schluss stehen: als eigene Zeilen, vor der Signatur
// oder am Ende der letzten Textzeile. So stehen sie nur einmal am Ende und die Obergrenze gilt sicher.
export function abschluss(text, einstellungen) {
  const e = normEinstellungen(einstellungen);
  let zeilen = String(text ?? '').trimEnd().split('\n');
  const leerWeg = () => { while (zeilen.length && !zeilen.at(-1).trim()) zeilen.pop(); };
  const tagZeilen = () => {
    const gefunden = [];
    for (leerWeg(); zeilen.length && NUR_HASHTAGS.test(zeilen.at(-1).trim()); leerWeg()) gefunden.unshift(...zeilen.pop().trim().split(/\s+/));
    return gefunden;
  };
  const vonKi = tagZeilen();
  if (e.signatur && zeilen.length && zeilen.at(-1).trim() === e.signatur) { zeilen.pop(); vonKi.push(...tagZeilen()); }
  const ende = zeilen.length ? zeilen.at(-1).match(HASHTAGS_AM_ZEILENENDE) : null;
  if (ende) { zeilen[zeilen.length - 1] = ende[1]; vonKi.push(...ende[2].trim().split(/\s+/)); }
  let rumpf = zeilen.join('\n');
  if (e.signatur && !rumpf.includes(e.signatur)) rumpf += '\n\n' + e.signatur;
  // Feste Hashtags zuerst, danach die passenden der KI, zusammen höchstens so viele wie erlaubt.
  // Schreibt die KI einen festen Hashtag schon selbst, bleibt ihre Schreibweise.
  const klein = (t) => t.toLowerCase();
  const fest = hashtagListe(e.hashtagsFest).map((t) => vonKi.find((k) => klein(k) === klein(t)) || t);
  const alle = [...fest, ...vonKi].filter((t, i, a) => a.findIndex((x) => klein(x) === klein(t)) === i).slice(0, e.hashtagZahl);
  const tags = alle.join(' ');
  return tags ? rumpf + '\n\n' + tags : rumpf;
}

export function clip(v) {
  return String(v ?? '').trim().slice(0, MAX_INPUT);
}

const clipPost = (v) => String(v ?? '').trim().slice(0, POST_MAX);
// Länge eines Posts, so wie LinkedIn zählt, und wie viele Zeichen er über der Grenze liegt
export function postLaenge(text) {
  const zeichen = String(text ?? '').trim().length;
  return { zeichen, zuLang: Math.max(0, zeichen - LINKEDIN_MAX) };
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

const zeilenListe = (text, max) => [...new Set(String(text ?? '').split('\n').map((z) => z.trim()).filter(Boolean))].slice(0, max);
export const serienListe = (text) => zeilenListe(text, 8);
export const angebotListe = (text) => zeilenListe(text, 8);

// Zählt nur gepostete Entwürfe: Wer zweimal erzeugt, ohne zu posten, bekommt zweimal dieselbe Folge.
export function naechsteFolge(entwuerfe, name) {
  return 1 + Math.max(0, ...(entwuerfe || []).filter((d) => d && d.gepostet && d.serie && d.serie.name === name).map((d) => Number(d.serie.nr) || 0));
}

// Das Wort, das Leser in die Kommentare schreiben. Immer in Grossbuchstaben, ohne Sonderzeichen.
export function kontaktStichwort(einstellungen) {
  return String((einstellungen && einstellungen.kontaktStichwort) || '').replace(/[^\p{L}\p{N}]/gu, '').toUpperCase() || 'INFO';
}

function kontaktAufruf(e) {
  if (e.kontaktweg === 'Direktnachricht') return 'Wer das Angebot möchte, schreibt dem Autor eine Direktnachricht auf LinkedIn.';
  if (e.kontaktweg === 'Buchungslink' && e.kontaktAdresse) return `Wer das Angebot möchte, bucht über diesen Link, der unverändert als eigene Zeile im Post steht: ${e.kontaktAdresse}`;
  if (e.kontaktweg === 'E-Mail' && e.kontaktAdresse) return `Wer das Angebot möchte, schreibt an diese Adresse, die unverändert im Post steht: ${e.kontaktAdresse}`;
  return `Wer das Angebot möchte, schreibt das Wort «${kontaktStichwort(e)}» in die Kommentare und bekommt es danach per Nachricht. Nenne das Wort genau so, in Grossbuchstaben.`;
}

function zielBlock(angebot, einstellungen) {
  return [
    'Ziel dieses Posts: Anfragen gewinnen, ohne zu verkaufen.',
    '- Aufbau: ein echtes Problem aus dem Alltag der Zielgruppe, dann ein Stück der Lösung, das für sich schon nützt, dann das Angebot als Abkürzung für alle, die mehr wollen.',
    `- Das Angebot der Firma, wörtlich aus den Einstellungen: «${clip(angebot)}». Beschreibe es nur so weit, wie diese Worte es hergeben. Erfinde keinen Umfang, keinen Preis, keine Frist und keine Ergebnisse dazu.`,
    `- ${kontaktAufruf(normEinstellungen(einstellungen))}`,
    '- Genau ein Aufruf, am Schluss. Keine künstliche Knappheit („nur noch drei Plätze“), kein Druck, keine Versprechen. Der Ton bleibt der eines Technikers, der etwas Nützliches anbietet.',
  ].join('\n');
}

const stilBlock = (stil) => `Stilvorlage. So schreibt der Nutzer selbst. Die Stilvorlage hat Vorrang vor allen Stilregeln weiter unten: Übernimm Satzlänge, Wortwahl, Eigenheiten und Haltung so genau, dass ein Kollege den Autor erkennen würde. Übernimm nicht den Inhalt:\n<stil>\n${clip(stil)}\n</stil>`;

export function buildPostPrompt({ stichworte, ton, laenge, branche, profil, stil, antworten, thema, meinung, einstellungen, notiz, serie, beispiele, ziel, angebot }) {
  const anfragen = ziel === 'Anfragen gewinnen' && !!clip(angebot);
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
    parts.push('', stilBlock(stil));
  }
  if (thema) {
    const url = safeUrl(thema.quelle_url);
    parts.push('', 'Anlass ist ein aktuelles Thema:',
      `- Thema: ${clip(thema.titel)}`,
      `- Warum relevant: ${clip(thema.warum)}`,
      `- Quelle: ${clip(thema.quelle_titel) || 'nicht angegeben'}${url ? ' ' + url : ''}`,
      'Fasse die Nachricht in ein bis zwei Sätzen zusammen und zeige dann, was sie für Kunden der Firma praktisch bedeutet.');
    if (clip(meinung)) parts.push(`Meinung des Nutzers dazu, sie soll den Post tragen:\n<meinung>\n${clip(meinung)}\n</meinung>`);
  } else if (clip(notiz)) {
    parts.push('', 'Grundlage ist eine interne Notiz: ein Ticket, eine Störungsnotiz oder ein Changelog. Mach daraus eine Geschichte, die andere weiterbringt: die Ausgangslage, was getan wurde, was man daraus mitnimmt.',
      'Vertraulich, ohne Ausnahme: Nenne nie Kundennamen, Personennamen, Rechnernamen, IP-Adressen, Ticketnummern, interne Systemnamen oder Mail-Adressen aus der Notiz. Schreibe „ein Kunde“ oder „ein Team“. Eine Branche nennst du nur, wenn sie in der Notiz steht und den Kunden nicht erkennbar macht.',
      'Übersetze Abkürzungen und Fachkürzel in Sätze, die auch ein Geschäftsführer versteht. Nimm in die Prüfliste jede Angabe auf, an der man den Kunden erkennen könnte.',
      `<notiz>\n${clip(notiz)}\n</notiz>`);
  } else {
    parts.push('', `Stichworte des Nutzers:\n<stichworte>\n${clip(stichworte)}\n</stichworte>`);
    const qa = (antworten || []).filter((a) => a && clip(a.antwort));
    if (qa.length) {
      parts.push('Antworten des Nutzers auf Rückfragen:');
      qa.forEach((a, i) => parts.push(`${i + 1}. Frage: ${clip(a.frage)}\n   Antwort: ${clip(a.antwort)}`));
    }
  }
  if (serie && clip(serie.name)) {
    parts.push('', `Dieser Post gehört zur Serie «${clip(serie.name)}», Folge ${Number(serie.nr) || 1}. Eine Serie lebt vom Wiedererkennen: Halte den Aufbau schlicht und gleichbleibend, ein Gedanke pro Folge. Den Seriennamen und die Folge setzt die App aufs Bild, schreib sie nicht in den Text.`);
  }
  const gut = (beispiele || []).filter((b) => clip(b)).slice(0, 3);
  if (gut.length) {
    parts.push('', 'Diese früheren Posts des Nutzers sind bei den Lesern gut angekommen. Lerne daraus Länge, Aufbau und Art des Einstiegs. Übernimm keine Inhalte und keine Formulierungen:');
    gut.forEach((b, i) => parts.push(`<beispiel nr="${i + 1}">\n${clip(b).slice(0, 1500)}\n</beispiel>`));
  }
  if (anfragen) parts.push('', zielBlock(angebot, einstellungen));
  parts.push('', EHRLICH, '', handwerk(einstellungen, anfragen), '', NATUERLICH, '',
    'Zu jeder Variante gehört eine Bildzeile: die Kernaussage des Posts als Schlagzeile für ein Bild, höchstens 60 Zeichen, ohne Hashtags, ohne Anführungszeichen, ohne Punkt am Ende. Auch für sie gilt die Ehrlichkeitsregel.',
    'Erstelle zusätzlich eine Prüfliste: jede Zahl, jeder Name und jede Behauptung im Post, die der Nutzer vor dem Veröffentlichen prüfen sollte, je ein kurzer Satz. Nenne dabei, woher die Angabe stammt.',
    `Ordne den Post genau einer Themensäule zu: ${SAEULEN.map((s) => '«' + s + '»').join(', ')}. «Angebot» nur, wenn der Post etwas anbietet.`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"varianten": [{"titel": "zwei bis drei Wörter", "text": "der Post", "bildzeile": "Schlagzeile für das Bild"}, {"titel": "...", "text": "...", "bildzeile": "..."}, {"titel": "...", "text": "...", "bildzeile": "..."}], "pruefen": ["Hinweis 1", "Hinweis 2"], "saeule": "eine der Themensäulen"}');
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
  return { varianten, pruefen, saeule: SAEULEN.includes(value.saeule) ? value.saeule : SAEULEN[0] };
}

// Suchgebiet für «Aktuelle Themen». «Alles» sucht ohne Einschränkung.
export const THEMENGEBIETE = ['Alles', 'Sicherheit', 'Microsoft 365', 'Citrix und Arbeitsplatz', 'Cloud und Rechenzentrum', 'Netzwerk', 'KI im IT-Betrieb'];
export const FOKUS_MAX = 80;
export function normFokus(text) {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, FOKUS_MAX);
  return t === 'Alles' ? '' : t;
}

export function buildTopicsPrompt({ branche, heute, fokus }) {
  const f = normFokus(fokus);
  return [
    `Heute ist der ${clip(heute)}. Suche im Netz nach Themen der letzten sieben Tage für die Branche „${clip(branche)}“,`,
    'über die ein Techniker eines IT-Dienstleisters im deutschsprachigen Raum auf LinkedIn etwas Eigenes sagen kann.',
    'Bevorzuge deutschsprachige Quellen und Herstellerseiten.',
    f
      ? `Schwerpunkt: ${f}. Nimm nur Themen zu diesem Schwerpunkt. Findest du dazu in den letzten sieben Tagen wenig, dann nimm lieber weniger Themen oder Themen der letzten 30 Tage, aber nie welche ausserhalb des Schwerpunkts.`
      : 'Geeignet sind Sicherheitslücken und Updates, neue Versionen wichtiger Produkte, Ausfälle, Neues zu KI im IT-Betrieb, Regeln und Fristen.',
    f
      ? 'Wähle bis zu sechs Themen. Nimm nur Themen, zu denen du eine Quelle gefunden hast.'
      : 'Wähle vier bis sechs Themen aus verschiedenen Bereichen. Nimm nur Themen, zu denen du eine Quelle gefunden hast.',
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"themen": [{"rubrik": "ein Wort, z. B. Sicherheit", "titel": "Schlagzeile, höchstens 80 Zeichen", "warum": "ein Satz: warum das für Kunden eines IT-Dienstleisters wichtig ist", "quelle_titel": "Name der Quelle", "quelle_url": "https://..."}]}',
  ].join('\n');
}

// Adressen, die die Websuche wirklich geliefert hat: Suchtreffer und Zitate im Text. Nur https.
export function quellenAusAntwort(content) {
  const urls = [];
  for (const b of Array.isArray(content) ? content : []) {
    if (!b || typeof b !== 'object') continue;
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) urls.push(r && r.url);
    if (b.type === 'text' && Array.isArray(b.citations)) for (const c of b.citations) urls.push(c && c.url);
  }
  return [...new Set(urls.map(safeUrl).filter(Boolean))];
}

// Vergleichsform einer Adresse: ohne www., ohne Anker, ohne Schrägstrich am Ende
function quellenSchluessel(u) {
  const url = new URL(u);
  return url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/+$/, '') + url.search;
}

// quellen: Adressen aus der Websuche (quellenAusAntwort). Ist die Liste da, bleiben nur Themen, deren Link darin
// vorkommt. So kann kein abgeschriebener oder erfundener Link wie eine belegte Quelle aussehen.
export function parseTopics(value, quellen) {
  const list = value && Array.isArray(value.themen) ? value.themen : null;
  if (!list) throw new Error('Die Antwort enthielt keine Themen.');
  const belegt = Array.isArray(quellen) ? new Set(quellen.map(quellenSchluessel)) : null;
  const themen = list
    .filter((t) => t && typeof t === 'object' && typeof t.titel === 'string' && t.titel.trim())
    .map((t) => ({
      rubrik: typeof t.rubrik === 'string' ? t.rubrik.trim() : '',
      titel: t.titel.trim(),
      warum: typeof t.warum === 'string' ? t.warum.trim() : '',
      quelle_titel: typeof t.quelle_titel === 'string' ? t.quelle_titel.trim() : '',
      quelle_url: safeUrl(t.quelle_url),
    }))
    .filter((t) => !belegt || (t.quelle_url && belegt.has(quellenSchluessel(t.quelle_url))))
    .slice(0, 6);
  if (!themen.length) throw new Error(belegt ? 'Claude hat keine Themen mit belegter Quelle gefunden. Versuche es noch einmal.' : 'Es wurden keine Themen gefunden.');
  return themen;
}

// angebot: gesetzt, wenn der Post Anfragen gewinnen soll. Dann bleibt der Aufruf am Schluss erhalten.
export function buildRefinePrompt({ text, wunsch, profil, einstellungen, stil, angebot }) {
  const anfragen = !!clip(angebot);
  return [
    'Überarbeite diesen LinkedIn-Post nach dem Wunsch des Nutzers. Inhalt und Fakten bleiben gleich.',
    `Wunsch: ${clip(wunsch)}`,
    profilBlock(profil),
    ...(clip(stil) ? ['', stilBlock(stil)] : []),
    ...(anfragen ? ['', zielBlock(angebot, einstellungen)] : []),
    '',
    EHRLICH,
    '',
    handwerk(einstellungen, anfragen),
    '',
    NATUERLICH,
    '',
    `Der Post:\n<post>\n${clipPost(text)}\n</post>`,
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

export function buildHookPrompt({ text, profil, einstellungen, vorher }) {
  return [
    'Du bist ein strenger Redaktor für LinkedIn. Beurteile nur den Einstieg dieses Posts: die erste Zeile.',
    'Auf LinkedIn sieht man zuerst nur sie. Sie entscheidet, ob jemand auf «mehr anzeigen» klickt.',
    'Gib eine Note von 1 (blättert jeder weiter) bis 10 (kaum zu überlesen) und begründe sie in einem Satz: Was funktioniert, was fehlt?',
    'Schlage dann drei stärkere Einstiege vor, die die erste Zeile ersetzen können. Jeder höchstens 140 Zeichen, jeder mit einem anderen Mittel:',
    'eine konkrete Szene, eine überraschende Beobachtung, eine klare These. Sie müssen zum Rest des Posts passen, der unverändert bleibt.',
    'Die Vorschläge dürfen nur Angaben verwenden, die schon im Post stehen. Keine Übertreibung, kein Köder, der im Post nicht eingelöst wird.',
    'Jeder Vorschlag muss genau die Schwäche beheben, die du im Urteil nennst: Fehlt Spannung, ein Problem oder das Thema, dann muss es im Vorschlag erkennbar sein.',
    'Gib jedem Vorschlag eine eigene Note nach demselben Massstab wie der ersten Zeile: die Note, die der Post mit diesem Einstieg bekäme. Sei dabei genauso streng, ein Vorschlag ist nicht automatisch besser.',
    'Nenne nur Vorschläge, die nach diesem Massstab mindestens einen Punkt besser sind als die jetzige erste Zeile. Prüfe jeden so, als stünde er schon im Post. Wäre er nicht besser, schreib ihn neu, bevor du antwortest.',
    '',
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    handwerk(einstellungen),
    '',
    NATUERLICH,
    '',
    vorher && vorher.satz ? `Du hast diesen Post schon einmal bewertet. Damals lautete die erste Zeile so und bekam die Note ${vorher.note}:\n<frueher>\n${clip(vorher.satz)}\n${clip(vorher.urteil || '')}\n</frueher>\nVerwende denselben Massstab. Ist die neue erste Zeile besser als die frühere, muss ihre Note höher sein, ist sie schwächer, tiefer.\n` : null,
    `Die erste Zeile:\n<hook>\n${clip(hookVon(text))}\n</hook>`,
    '',
    `Der ganze Post:\n<post>\n${clipPost(text)}\n</post>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"note": 7, "urteil": "ein Satz", "vorschlaege": [{"text": "Einstieg 1", "note": 8}, {"text": "Einstieg 2", "note": 8}, {"text": "Einstieg 3", "note": 9}]}',
  ].join('\n');
}

const hookNote = (wert) => {
  const n = typeof wert === 'boolean' || wert === null || wert === undefined || wert === '' ? NaN : Number(wert);
  return Number.isFinite(n) ? Math.min(10, Math.max(1, Math.round(n))) : null;
};
// Ein Vorschlag ist ein Text mit eigener Note. Ältere Entwürfe haben nur den Text gespeichert.
export function hookVorschlag(v) {
  if (typeof v === 'string') return { text: v.trim(), note: null };
  if (v && typeof v === 'object' && typeof v.text === 'string') return { text: v.text.trim(), note: hookNote(v.note) };
  return { text: '', note: null };
}
export function parseHook(value) {
  if (!value || typeof value !== 'object') throw new Error('Die Antwort enthielt keine Bewertung.');
  const note = hookNote(value.note);
  if (note === null) throw new Error('Die Antwort enthielt keine Note.');
  const vorschlaege = (Array.isArray(value.vorschlaege) ? value.vorschlaege : []).map(hookVorschlag).filter((v) => v.text).slice(0, 3);
  if (!vorschlaege.length) throw new Error('Die Antwort enthielt keine Vorschläge.');
  return { note, urteil: typeof value.urteil === 'string' ? value.urteil.trim() : '', vorschlaege };
}
// Nach «Übernehmen»: Die Note des gewählten Satzes wird zur Note des Posts. Ohne Note wird die Bewertung verworfen.
export function nachHookWechsel(hook, text, alterSatz) {
  if (!hook || !Array.isArray(hook.vorschlaege)) return null;
  const alle = hook.vorschlaege.map(hookVorschlag);
  const gewaehlt = alle.find((v) => v.text === text);
  if (!gewaehlt || gewaehlt.note === null) return null;
  const neu = { note: gewaehlt.note, urteil: '', vorschlaege: alle.filter((v) => v !== gewaehlt), uebernommen: true };
  if (alterSatz) neu.vorher = { satz: alterSatz, note: hook.note, urteil: hook.urteil || '' };
  return neu;
}
// Gezeigt werden nur Einstiege, die über der jetzigen Note liegen. Vorschläge ohne Note stammen aus älteren Entwürfen.
export function bessereVorschlaege(hook) {
  if (!hook || !Array.isArray(hook.vorschlaege)) return [];
  return hook.vorschlaege.map(hookVorschlag).filter((v) => v.text && (v.note === null || v.note > hook.note)).sort((a, b) => (b.note || 0) - (a.note || 0));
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
    `Der Post:\n<post>\n${clipPost(text)}\n</post>`,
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

// Wo die App Profil und Entwürfe ablegt, je nach Laufzeit: in Claude, auf dem eigenen Server, im OneDrive oder im Browser
const SPEICHER_HINWEIS = {
  onedrive: 'Schlüssel, Profil und Entwürfe liegen in deinem OneDrive. Nur du siehst sie.',
  server: 'Profil und Entwürfe liegen auf dem Server, auf allen Geräten gleich.',
  claude: 'Profil und Entwürfe werden in Claude gespeichert.',
  browser: 'Profil und Entwürfe werden in diesem Browser gespeichert.',
};
export function speicherHinweis(ort) { return SPEICHER_HINWEIS[ort] || SPEICHER_HINWEIS.browser; }
// Welcher Hinweis gilt: verbunden der Ort der Laufzeit. Hinter der PIN ist noch nichts geladen, die Daten liegen
// aber trotzdem dort und nicht im Browser.
export function speicherOrt({ remote, ort, gesperrt }) {
  if (remote) return ort || 'claude';
  return gesperrt && ort ? ort : 'browser';
}

// Meldung, wenn die Ablage (Server oder OneDrive) nicht mitmacht. Fehlt die Freigabe, zählt deren eigene Erklärung.
export function ablageFehler(ort, fehler, rest) {
  if (fehler && fehler.code === 'keine_freigabe' && fehler.message) return fehler.message;
  if (fehler && fehler.code === 'zu_gross') return 'Das ist zu gross zum Speichern. ' + rest;
  return (ort === 'onedrive' ? 'OneDrive ist' : 'Der Server ist') + ' nicht erreichbar. ' + rest;
}

// ---------- Bildvorlage ----------
// Helle Schrift auf dunklem Grund, dunkle auf hellem. Gemessen an der wahrgenommenen Helligkeit.
export function schriftfarbeAuf(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex ?? ''));
  if (!m) return '#ffffff';
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0b0f09' : '#ffffff';
}

// ---------- Datensicherung ----------
const SICHERUNG = 'linkedin-post-generator-sicherung';
const istObjekt = (w) => !!w && typeof w === 'object' && !Array.isArray(w);

export function istEntwurf(w) {
  return istObjekt(w) && typeof w.id === 'string' && /^[\w-]{1,40}$/.test(w.id)
    && Array.isArray(w.pruefen) && w.pruefen.every((p) => typeof p === 'string')
    && Array.isArray(w.varianten) && w.varianten.length > 0 && w.varianten.every((v) => istObjekt(v) && typeof v.text === 'string');
}

export function baueSicherung({ profil, stil, einstellungen, entwuerfe, ideen = [] }, erstellt) {
  return { art: SICHERUNG, version: 1, erstellt, profil, stil, einstellungen, entwuerfe, ideen };
}

// Liest eine Sicherung und behält nur, was die App kennt. Wirft, wenn die Datei keine Sicherung ist.
export function leseSicherung(text) {
  let w;
  try { w = JSON.parse(String(text ?? '')); } catch { w = null; }
  if (!istObjekt(w) || w.art !== SICHERUNG) throw new Error('Diese Datei ist keine Sicherung des LinkedIn Post Generator.');
  const p = istObjekt(w.profil) ? w.profil : {};
  return {
    erstellt: typeof w.erstellt === 'string' ? w.erstellt : '',
    profil: Object.fromEntries(['was', 'wen', 'tabu'].map((k) => [k, typeof p[k] === 'string' ? clip(p[k]) : ''])),
    stil: typeof w.stil === 'string' ? clip(w.stil) : '',
    einstellungen: normEinstellungen(w.einstellungen),
    entwuerfe: (Array.isArray(w.entwuerfe) ? w.entwuerfe : []).filter(istEntwurf),
    ideen: normIdeen(w),
  };
}

// ---------- Klingt nach KI? ----------
// Feste Prüfung ohne KI: findet Stellen, an denen Leser Maschinentext erkennen. Jeder Fund nennt Grund und Fundstelle.
const KI_MUSTER = [
  ['Gedankenstrich als Satzzeichen. Punkt oder Komma wirken natürlicher', /\S*\s[\u2013\u2014]\s\S*/g],
  ['Floskel', /in der heutigen (schnelllebigen |digitalen )?(welt|zeit)|gamechanger|game-changer|lasst uns eintauchen|lass uns eintauchen|auf das nächste level|next level|tauchen wir ein|stolz(,)? (zu )?verkünden|ich freue mich(,)? (euch )?mitzuteilen|in einer welt, in der|es ist kein geheimnis|spoiler:|hand aufs herz/gi],
  ['Muster «nicht nur, sondern auch»', /nicht nur\b[^.!?\n]{1,80}\bsondern auch/gi],
  ['Emoji als Aufzählungszeichen', /^[\u2705\u2714\u27a1\u2b50\u{1f449}\u{1f539}\u{1f538}\u{1f680}\u{1f4a1}\u{1f4cc}\u{1f525}\u2022\u25aa]\ufe0f?\s.*$/gmu],
  ['Angekündigtes Fazit', /^(fazit|zusammengefasst|kurz gesagt|mein learning|die moral)\s*:.*$/gim],
  ['Kurze Frage als Kunstgriff', /(^|[.!?]\s)(die wahrheit|das ergebnis|der grund|das problem|die lösung|der haken)\?/gi],
  ['Ankündigung einer Liste', /hier sind (meine |die |drei |vier |fünf |\d+ )/gi],
];

export function findeKiMuster(text) {
  const t = String(text ?? '');
  const funde = [];
  for (const [grund, muster] of KI_MUSTER) {
    for (const m of t.matchAll(muster)) {
      const stelle = m[0].trim();
      if (stelle && funde.length < 12) funde.push({ grund, stelle: stelle.length > 80 ? stelle.slice(0, 80) : stelle });
    }
  }
  return funde;
}

// ---------- Vertrauliches in Posts ----------
// Geprüft wird jeder Post, nicht nur solche aus Tickets: Solche Angaben können auch in Stichworten oder Antworten stehen.
// Vier Zahlen mit Punkten sind auch Versionen, etwa NetScaler 14.1.38.53. Private Adressen gelten immer als Adresse.
function istIpAdresse(t, i) {
  const wert = /^[\d.]+/.exec(t.slice(i))[0].replace(/\.$/, '');
  const [a, b, ...rest] = wert.split('.').map(Number);
  if ([a, b, ...rest].some((n) => n > 255)) return false;
  if (a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return true;
  const davor = t.slice(Math.max(0, i - 40), i).split('\n').pop();
  return !/\b(?:version|build|release|firmware)\b/i.test(davor) && !/\b(?:NetScaler|ADC|VDA|ESXi|vCenter|v)[\s.]*$/i.test(davor);
}
const VERTRAULICH = [
  ['Mail-Adresse', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['IP-Adresse', /\b\d{1,3}(?:\.\d{1,3}){3}\b/g, istIpAdresse],
  ['Interner Rechnername', /\b[\w-]+(?:\.[\w-]+)*\.(?:local|lan|intern|internal|corp)\b/gi],
  // Öffentliche Kennungen wie CVE-2026-1234, KB-5031, RFC-1918 oder die Prüfung AZ-104 sind keine Tickets
  ['Ticketnummer', /\b(?:(?!(?:CVE|ISO|DIN|EN|IEC|IEEE|RFC|KB|BSI|VDE|NIS|CIS|SHA|AES|UTF|USB|TLS|TCP|UDP|WIN|COVID|SARS|HTTP|HTTPS|WPA)-|(?:AZ|MS|SC|MD|PL|DP|AI|MB)-\d{3}\b|(?:IT|KI|AI)-(?:19|20)\d{2}\b)[A-Z]{2,10}-\d{2,}|(?:INC|REQ|CHG|RITM|SR)\d{4,})\b/g],
];
// erlaubt: Text mit Angaben, die die Firma selbst hinterlegt hat (Kontakt, Schlusszeile, Angebote). Was darin steht,
// gilt nicht als vertraulich.
export function findeVertrauliches(text, erlaubt = '') {
  let t = String(text ?? '');
  const frei = String(erlaubt ?? '');
  const funde = [];
  for (const [grund, muster, gilt] of VERTRAULICH) {
    for (const m of t.matchAll(muster)) if (!frei.includes(m[0]) && (!gilt || gilt(t, m.index))) funde.push({ grund, stelle: m[0] });
    t = t.replace(muster, ' ');
  }
  return funde;
}
// Hinweis unter dem Post, je nachdem ob er aus einer Notiz entstand
export function vertraulichHinweis(funde, ausNotiz) {
  if (!funde.length) return '';
  const liste = funde.map((x) => x.grund + ' «' + x.stelle + '»').join(', ');
  return ausNotiz
    ? 'Aus der Notiz ist etwas Vertrauliches im Text geblieben: ' + liste + '. Bitte entfernen, bevor du postest.'
    : 'Im Text steht etwas, das vertraulich sein könnte: ' + liste + '. Prüfe es, bevor du postest.';
}
// Was die Firma selbst hinterlegt hat und darum im Post stehen darf
export function firmenAngaben(e) {
  const x = e || {};
  return [x.kontaktAdresse, x.signatur, x.angebote, x.hashtagsFest].filter((v) => typeof v === 'string').join('\n');
}

// ---------- Redaktionskalender ----------
const TAG = 86_400_000;
const alsZeit = (datum) => Date.parse(datum + 'T00:00:00Z');
const alsDatum = (zeit) => new Date(zeit).toISOString().slice(0, 10);
export const GUTE_TAGE = [2, 3, 4]; // Dienstag bis Donnerstag
export const istGuterTag = (datum) => GUTE_TAGE.includes(new Date(alsZeit(datum)).getUTCDay());

// Die nächsten freien Tage von Dienstag bis Donnerstag nach «heute»
// Ein Datum aus dem Kalenderfeld, aber nur wenn es vollständig ist, frühestens heute und höchstens zwei Jahre voraus.
// Beim Tippen des Jahres liefert der Browser Zwischenstände wie 0002-12-20, die sonst sofort eingeplant würden.
export function gueltigerTermin(datum, heute) {
  if (typeof datum !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(datum) || Number.isNaN(Date.parse(datum + 'T12:00:00Z'))) return null;
  const grenze = String(Number(heute.slice(0, 4)) + 2) + heute.slice(4);
  return datum >= heute && datum <= grenze ? datum : null;
}

// Nach dem Neuladen der Entwürfe: Das offene Ergebnis ersetzt seinen Eintrag in der Liste, damit Kalender und Ergebnis
// dasselbe Objekt ändern. Termin, «gepostet» und Ergebnis kommen vom Server, der Text bleibt, wie er offen ist.
export function offenesErgebnisAbgleichen(entwuerfe, offen) {
  if (!offen || !offen.id) return entwuerfe;
  const i = entwuerfe.findIndex((d) => d && d.id === offen.id);
  if (i < 0) return entwuerfe;
  for (const k of ['geplant', 'gepostet', 'ergebnis']) {
    if (k in entwuerfe[i]) offen[k] = entwuerfe[i][k]; else delete offen[k];
  }
  const liste = entwuerfe.slice();
  liste[i] = offen;
  return liste;
}

export function naechsteTermine(heute, belegt, anzahl) {
  const voll = new Set(belegt || []); const termine = [];
  for (let t = alsZeit(heute) + TAG; termine.length < anzahl && t < alsZeit(heute) + 400 * TAG; t += TAG) {
    const d = alsDatum(t);
    if (istGuterTag(d) && !voll.has(d)) termine.push(d);
  }
  return termine;
}

export function kalenderWochen(heute, wochen) {
  const t0 = alsZeit(heute); const montag = t0 - ((new Date(t0).getUTCDay() + 6) % 7) * TAG;
  return Array.from({ length: wochen }, (_, w) => Array.from({ length: 7 }, (_, d) => alsDatum(montag + (w * 7 + d) * TAG)));
}

// Kalenderdatei mit einem Termin je geplantem Post um 8 Uhr Ortszeit und einer Erinnerung zum Termin
export function baueIcs(termine, jetzt) {
  const text = (t) => String(t ?? '').replace(/\s+/g, ' ').trim().replace(/([\\;,])/g, '\\$1');
  const stempel = String(jetzt).replace(/[-:]/g, '').replace(/\.\d+/, '');
  const zeilen = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flexunite//LinkedIn Post Generator//DE'];
  for (const t of termine || []) {
    if (!t || !/^\d{4}-\d{2}-\d{2}$/.test(t.datum)) continue;
    const tag = t.datum.replace(/-/g, '');
    zeilen.push('BEGIN:VEVENT', `UID:${t.id}@linkedin-post-generator`, `DTSTAMP:${stempel}`, `DTSTART:${tag}T080000`, `DTEND:${tag}T081500`,
      `SUMMARY:LinkedIn-Post: ${text(t.titel)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:LinkedIn-Post veröffentlichen', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  zeilen.push('END:VCALENDAR');
  return zeilen.join('\r\n') + '\r\n';
}

// ---------- Kommentar-Helfer ----------
// Das Stichwort zählt nur als ganzes Wort: «informativ» ist keine Anfrage nach INFO.
export function enthaeltStichwort(kommentar, wort) {
  const w = String(wort || '').replace(/[^\p{L}\p{N}]/gu, '');
  if (!w) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, 'iu').test(String(kommentar ?? ''));
}

// angebot: das Angebot des Posts, unter dem der Kommentar steht. Nur Angebote aus den Einstellungen gelten.
export function buildReplyPrompt({ kommentar, post, profil, einstellungen, angebot }) {
  const e = normEinstellungen(einstellungen);
  const anfrage = e.kontaktweg === 'Kommentar-Stichwort' && !!e.angebote && enthaeltStichwort(clip(kommentar), kontaktStichwort(e));
  const liste = angebotListe(e.angebote);
  const gemeint = liste.includes(angebot) ? angebot : liste.length === 1 ? liste[0] : '';
  const was = gemeint ? `das Angebot «${gemeint}»` : 'das Angebot, das im Post genannt ist (nenne es nicht beim Namen, wenn es im Post nicht steht)';
  return [
    'Unter einem LinkedIn-Post des Nutzers steht ein Kommentar. Schlage drei Antworten vor, die der Nutzer selbst darunter schreiben kann.',
    'Die drei unterscheiden sich deutlich: eine kurze, herzliche. Eine, die mit einer echten Rückfrage das Gespräch weiterführt. Eine, die fachlich auf den Inhalt eingeht.',
    'Jede höchstens 300 Zeichen, ohne Hashtags, in der Sprache des Kommentars. Geh auf das ein, was wirklich im Kommentar steht. Bei Kritik: sachlich bleiben, zugeben, was stimmt, nicht rechtfertigen.',
    'Keine Verkaufsantwort. Behaupte nichts über die Firma oder ihre Kunden, das nicht im Post oder im Firmenprofil steht.',
    ...(anfrage ? [`Der Kommentar enthält das Stichwort «${kontaktStichwort(e)}»: Diese Person möchte ${was}. Die Antworten bestätigen kurz, dass es per Nachricht kommt. Schreibe zusätzlich die Direktnachricht dazu: persönlich, höchstens 500 Zeichen, ohne Verkaufsdruck, mit einem Platzhalter [Link oder Anhang] für das, was der Nutzer mitschickt.`] : []),
    '',
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    NATUERLICH,
    '- Schweizer Rechtschreibung: nie Eszett, immer „ss“.',
    '',
    `Der Post des Nutzers:\n<post>\n${clipPost(post) || 'nicht angegeben'}\n</post>`,
    '',
    `Der Kommentar:\n<kommentar>\n${clip(kommentar)}\n</kommentar>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    anfrage ? '{"antworten": [{"art": "zwei Wörter", "text": "Antwort"}, {"art": "...", "text": "..."}, {"art": "...", "text": "..."}], "nachricht": "Direktnachricht"}'
      : '{"antworten": [{"art": "zwei Wörter", "text": "Antwort"}, {"art": "...", "text": "..."}, {"art": "...", "text": "..."}]}',
  ].join('\n');
}

export function parseReplies(value) {
  const list = value && Array.isArray(value.antworten) ? value.antworten : null;
  if (!list) throw new Error('Die Antwort enthielt keine Vorschläge.');
  const antworten = list.map((a, i) => ({ art: a && typeof a.art === 'string' && a.art.trim() ? a.art.trim() : `Antwort ${i + 1}`, text: a && typeof a.text === 'string' ? a.text.trim() : '' }))
    .filter((a) => a.text).slice(0, 3);
  if (!antworten.length) throw new Error('Die Antwort enthielt keine Vorschläge.');
  return { antworten, nachricht: typeof value.nachricht === 'string' ? value.nachricht.trim() : '' };
}

// ---------- Lernkurve ----------
const anzahl = (w) => { const n = Number(w); return Number.isFinite(n) && n > 0 ? n : 0; };
// Ein Kommentar zählt dreifach: Er kostet Leser mehr Mühe als eine Reaktion und bringt mehr Reichweite.
export function wirkung(ergebnis) {
  // Aus dem Export von LinkedIn kommen nur «Interaktionen» (Reaktionen, Kommentare, Reposts, Klicks zusammen)
  return ergebnis ? Math.max(anzahl(ergebnis.reaktionen) + 3 * anzahl(ergebnis.kommentare), anzahl(ergebnis.interaktionen)) : 0;
}
// Die Texte der Posts, die am besten gelaufen sind. Sie dienen neuen Posts als Vorbild.
export function besteBeispiele(entwuerfe, wieViele) {
  return (entwuerfe || []).filter((d) => d && Array.isArray(d.varianten) && wirkung(d.ergebnis) > 0)
    .sort((a, b) => wirkung(b.ergebnis) - wirkung(a.ergebnis)).slice(0, wieViele)
    .map((d) => (d.varianten[d.ergebnis.variante] || d.varianten[0]).text);
}

// ---------- In LinkedIn öffnen ----------
// Öffnet das Beitragsfenster von LinkedIn. Der Text reist in der Adresse mit, solange sie nicht zu lang wird.
export const LINKEDIN_URL_MAX = 8000;
export function linkedinUrl(text) {
  const basis = 'https://www.linkedin.com/feed/?shareActive=true';
  const t = String(text || '').trim();
  if (!t) return basis;
  const url = basis + '&text=' + encodeURIComponent(t);
  return url.length > LINKEDIN_URL_MAX ? basis : url;
}

// ---------- Themen-Mix ----------
export function saeuleVon(d) {
  if (d && d.angebot) return 'Angebot';
  return d && SAEULEN.includes(d.saeule) ? d.saeule : SAEULEN[0];
}
// Mischung der letzten acht geplanten oder geposteten Posts, mit Hinweisen, wenn sie einseitig wird
export function themenMix(entwuerfe) {
  const liste = (entwuerfe || []).filter((d) => d && (d.geplant || d.gepostet))
    .sort((a, b) => String(a.geplant || a.erstellt || '').localeCompare(String(b.geplant || b.erstellt || ''))).slice(-8);
  const anzahl = Object.fromEntries(SAEULEN.map((s) => [s, 0]));
  const folge = liste.map(saeuleVon);
  for (const s of folge) anzahl[s]++;
  const hinweise = [];
  if (folge.some((s, i) => s === 'Angebot' && folge[i + 1] === 'Angebot' && folge[i + 2] === 'Angebot')) {
    hinweise.push('Drei Angebote hintereinander: Leser merken das schnell. Plan dazwischen einen Post mit Fachwissen oder einen Blick hinter die Kulissen.');
  } else if (liste.length >= 4 && anzahl.Angebot / liste.length > 0.4) {
    hinweise.push('Mehr als ein Drittel der Posts bietet etwas an. Gut läuft eher einer von vier oder fünf.');
  }
  if (liste.length >= 4) {
    for (const s of SAEULEN.slice(0, 3)) if (!anzahl[s]) hinweise.push('Noch nichts aus «' + s + '». Abwechslung hält die Leser bei der Stange.');
  }
  return { gesamt: liste.length, anzahl, hinweise };
}

// ---------- Kollegen-Boost ----------
// Die Nummer eines LinkedIn-Posts aus seinem Link, oder null
export function linkedinPostId(url) {
  let u;
  try { u = new URL(String(url || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || !/(^|\.)linkedin\.com$/.test(u.hostname)) return null;
  let pfad;
  try { pfad = decodeURIComponent(u.pathname); } catch { return null; }
  const m = pfad.match(/(?:activity|ugcPost|share)[:-](\d{10,25})/);
  return m ? m[1] : null;
}
export function buildBoostPrompt({ post, profil, einstellungen }) {
  const e = normEinstellungen(einstellungen);
  return [
    'Ein Techniker hat gerade diesen LinkedIn-Post veröffentlicht. Seine Kollegen wollen in der ersten Stunde kommentieren, damit LinkedIn den Post mehr Leuten zeigt.',
    'Schlage vier kurze Ideen für Kommentare vor, die Kollegen als Anstoss nehmen und in eigene Worte fassen. Jede höchstens 200 Zeichen, unterschiedlich im Ansatz:',
    'eine Frage zum Inhalt, eine eigene Erfahrung als Lücke zum Ausfüllen in eckigen Klammern (zum Beispiel [bei uns war es ...]), eine Ergänzung aus der Praxis, ein Hinweis, für wen der Post nützlich ist.',
    'Kein leeres Lob wie «Toller Post!», keine Hashtags, keine Werbung. Erfinde keine Erlebnisse, Zahlen, Kunden oder Namen: Was nur der Kollege wissen kann, kommt als Lücke in eckige Klammern.',
    `Sprache: ${e.sprache === 'Englisch' ? 'Englisch' : 'Deutsch'}, Anrede wie unter Kollegen.`,
    '',
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    NATUERLICH,
    '- Schweizer Rechtschreibung: nie Eszett, immer „ss“.',
    '',
    `Der Post:\n<post>\n${clipPost(post)}\n</post>`,
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"ideen": ["Idee 1", "Idee 2", "Idee 3", "Idee 4"]}',
  ].join('\n');
}
export function parseBoost(value) {
  const list = value && Array.isArray(value.ideen) ? value.ideen : [];
  const ideen = list.filter((t) => typeof t === 'string' && t.trim()).map((t) => ohneEszett(t.trim())).slice(0, 4);
  if (!ideen.length) throw new Error('Die Antwort enthielt keine Ideen für Kommentare.');
  return ideen;
}
export function boostNachricht(url, ideen) {
  return ['Ich habe gerade auf LinkedIn gepostet: ' + url, '',
    'Wenn ihr in der ersten Stunde kommentiert, zeigt LinkedIn den Beitrag mehr Leuten. Ein paar Ideen, gern in euren eigenen Worten und mit eurer eigenen Erfahrung:',
    ...(ideen || []).map((t, i) => (i + 1) + '. ' + t)].join('\n');
}
// Öffnet «In Teams teilen»: Dort wählt man Chat oder Kanal, die Nachricht steht schon drin
const TEAMS_URL_MAX = 3500;
export function teamsTeilenUrl(href, text) {
  const basis = 'https://teams.microsoft.com/share?href=' + encodeURIComponent(href) + '&msgText=';
  let t = String(text || '');
  while (t && (basis + encodeURIComponent(t)).length > TEAMS_URL_MAX) t = t.slice(0, Math.max(0, t.length - 200)).trimEnd();
  return basis + encodeURIComponent(t);
}

// ---------- Diktat ----------
export function mitDiktat(alt, neu) {
  const n = ohneEszett(String(neu || '')).trim();
  const a = String(alt || '');
  if (!n) return a;
  return (a + (!a || /\s$/.test(a) ? '' : ' ') + n).slice(0, MAX_INPUT);
}

// ---------- Ideen-Box ----------
export const IDEE_MAX = 500;
export const IDEEN_ANZAHL = 200;
export function neueIdee(text, jetzt, id) {
  const t = ohneEszett(String(text || '')).replace(/\r/g, '').trim().slice(0, IDEE_MAX);
  return t ? { id, text: t, erstellt: jetzt } : null;
}
export function normIdeen(wert) {
  const roh = wert && Array.isArray(wert.ideen) ? wert.ideen : [];
  const gesehen = new Set(); const liste = [];
  for (const i of roh) {
    if (!istObjekt(i) || !['id', 'text', 'erstellt'].every((k) => typeof i[k] === 'string') || gesehen.has(i.id)) continue;
    gesehen.add(i.id);
    liste.push(typeof i.verwendet === 'string' ? { id: i.id, text: i.text, erstellt: i.erstellt, verwendet: i.verwendet } : { id: i.id, text: i.text, erstellt: i.erstellt });
  }
  return liste;
}
// Was die Ideen-Box zeigt: der Stand des Speichers, dazu Ideen dieses Geräts, deren Speichern noch aussteht.
// Eine Idee, die nur in einem alten Stand dieses Geräts steht, wurde anderswo gelöscht und kommt nicht zurück.
export function ideenStand(gespeichert, lokal, ausstehend) {
  const hier = normIdeen({ ideen: lokal }).filter((i) => (ausstehend || []).includes(i.id));
  return normIdeen({ ideen: [...hier, ...(gespeichert || [])] }).sort((a, b) => String(b.erstellt).localeCompare(String(a.erstellt)));
}
// Gehört der Text noch zur gewählten Idee? Angepasste Stichworte ja, ein anderes Thema nein.
export function ideePasst(idee, text) {
  const worte = (t) => new Set(String(t ?? '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
  const a = worte(idee), b = worte(text);
  if (!a.size) return String(idee ?? '').trim() === String(text ?? '').trim();
  return [...a].filter((w) => b.has(w)).length / a.size >= 0.3;
}
export const offeneIdeen = (ideen) => (ideen || []).filter((i) => !i.verwendet).sort((a, b) => String(a.erstellt).localeCompare(String(b.erstellt)));

// ---------- LinkedIn-Zahlen einlesen ----------
// Liest eine xlsx-Datei (Export von LinkedIn) ohne Zusatzbibliothek: Zip-Verzeichnis, Deflate und XML der Blätter
async function entpacke(daten, methode) {
  if (methode === 0) return daten;
  if (methode !== 8) throw new Error('Diese Datei ist anders gepackt als erwartet.');
  const strom = new Blob([daten]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(strom).arrayBuffer());
}
const xmlText = (t) => t.replace(/&(lt|gt|quot|apos|amp|#(\d+)|#x([0-9a-f]+));/gi, (_, n, d, x) =>
  d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[n.toLowerCase()]);
const attribut = (attrs, name) => { const m = attrs.match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? xmlText(m[1]) : ''; };
export async function leseXlsx(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let ende = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { ende = i; break; }
  if (ende < 0) throw new Error('Das ist keine Excel-Datei (xlsx).');
  const dateien = new Map(); const dec = new TextDecoder();
  let p = dv.getUint32(ende + 16, true);
  for (let n = dv.getUint16(ende + 10, true); n > 0; n--) {
    if (p + 46 > b.length || dv.getUint32(p, true) !== 0x02014b50) throw new Error('Die Excel-Datei ist beschädigt.');
    const methode = dv.getUint16(p + 10, true); const groesse = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true); const el = dv.getUint16(p + 30, true); const kl = dv.getUint16(p + 32, true);
    const lokal = dv.getUint32(p + 42, true); const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    dateien.set(name, { methode, groesse, lokal });
    p += 46 + nl + el + kl;
  }
  const lies = async (name) => {
    const f = dateien.get(name); if (!f) return '';
    const start = f.lokal + 30 + dv.getUint16(f.lokal + 26, true) + dv.getUint16(f.lokal + 28, true);
    return dec.decode(await entpacke(b.subarray(start, start + f.groesse), f.methode));
  };
  const geteilt = [...(await lies('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => [...m[1].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join(''));
  const ziele = Object.fromEntries([...(await lies('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\b([^>]*)\/?>/g)]
    .map((m) => [attribut(m[1], 'Id'), attribut(m[1], 'Target')]));
  const blaetter = [];
  for (const m of (await lies('xl/workbook.xml')).matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const ziel = ziele[attribut(m[1], 'r:id')] || '';
    const pfad = ziel.startsWith('/') ? ziel.slice(1) : 'xl/' + ziel.replace(/^\.\//, '');
    const xml = await lies(pfad);
    const zeilen = [];
    for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const nr = Number(attribut(r[1], 'r')) || zeilen.length + 1;
      const zeile = [];
      for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attribut(c[1], 'r').match(/^[A-Z]+/);
        const spalte = ref ? [...ref[0]].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1 : zeile.length;
        const typ = attribut(c[1], 't'); const inhalt = c[2] || '';
        const v = (inhalt.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        let wert = '';
        if (typ === 's') wert = geteilt[Number(v)] ?? '';
        else if (typ === 'inlineStr') wert = [...inhalt.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((t) => xmlText(t[1])).join('');
        else if (v !== undefined) wert = xmlText(v);
        while (zeile.length < spalte) zeile.push('');
        zeile[spalte] = wert;
      }
      while (zeilen.length < nr - 1) zeilen.push([]);
      zeilen[nr - 1] = zeile;
    }
    blaetter.push({ name: attribut(m[1], 'name'), zeilen });
  }
  return blaetter;
}
export function leseCsv(text) {
  const t = String(text || '').replace(/^\uFEFF/, '');
  const erste = t.split('\n')[0];
  const trenner = (erste.match(/;/g) || []).length > (erste.match(/,/g) || []).length ? ';' : ',';
  const zeilen = []; let zeile = []; let feld = ''; let inQ = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (inQ) {
      if (ch === '"' && t[i + 1] === '"') { feld += '"'; i++; } else if (ch === '"') inQ = false; else feld += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === trenner) { zeile.push(feld); feld = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && t[i + 1] === '\n') i++;
      zeile.push(feld); zeilen.push(zeile); zeile = []; feld = '';
    } else feld += ch;
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile); }
  return zeilen;
}
function zahlAus(w) {
  const s = String(w ?? '').replace(/['’\s]/g, '');
  if (!s) return 0;
  const n = /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, '')) : Number(s.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}
function datumAus(w) {
  const s = String(w ?? '').trim(); let m;
  const iso = (j, mo, t) => (Number(mo) >= 1 && Number(mo) <= 12 && Number(t) >= 1 && Number(t) <= 31 ? `${j}-${String(mo).padStart(2, '0')}-${String(t).padStart(2, '0')}` : '');
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return iso(m[1], m[2], m[3]);
  if ((m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/))) return iso(m[3], m[2], m[1]);
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return iso(m[3], m[1], m[2]);
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * TAG).toISOString().slice(0, 10);
  return '';
}
// Aus den Tabellen eines Exports: je Post Link, Datum, Interaktionen und Impressionen. LinkedIn legt im Blatt
// «TOP POSTS» zwei Tabellen nebeneinander, jede mit eigener Link-Spalte; darum zählt jede Link-Spalte als eigener Teil.
export function linkedinZahlen(tabellen) {
  const posts = new Map();
  const istKopf = (z) => typeof z === 'string' && z.length < 60 && !/^https?:/i.test(z) && /url|link/i.test(z);
  for (const zeilen of tabellen || []) {
    for (let k = 0; k < zeilen.length; k++) {
      const kopf = zeilen[k] || [];
      const starts = kopf.map((z, i) => (istKopf(z) ? i : -1)).filter((i) => i >= 0);
      if (!starts.length) continue;
      const teile = starts.map((s, n) => {
        const spalten = kopf.map((z, i) => ({ z: String(z || ''), i })).filter(({ i }) => i > s && i < (starts[n + 1] ?? Infinity));
        const finde = (re) => (spalten.find(({ z }) => re.test(z)) || { i: -1 }).i;
        return { url: s, datum: finde(/date|datum/i), impressionen: finde(/impression/i), interaktionen: finde(/engagement|interaktion/i) };
      });
      for (let r = k + 1; r < zeilen.length; r++) {
        const z = zeilen[r] || [];
        if (starts.some((s) => istKopf(z[s]))) break;
        for (const t of teile) {
          const id = linkedinPostId(z[t.url]);
          if (!id) continue;
          const p = posts.get(id) || { id, url: String(z[t.url]).trim(), datum: '', interaktionen: 0, impressionen: 0 };
          if (t.datum >= 0 && !p.datum) p.datum = datumAus(z[t.datum]);
          if (t.interaktionen >= 0) p.interaktionen = zahlAus(z[t.interaktionen]) || p.interaktionen;
          if (t.impressionen >= 0) p.impressionen = zahlAus(z[t.impressionen]) || p.impressionen;
          posts.set(id, p);
        }
      }
      break;
    }
  }
  return [...posts.values()];
}
// Ordnet die Zahlen den Entwürfen zu: über den gespeicherten Link, sonst über den einzigen geposteten Entwurf
// ohne Link, der für diesen Tag geplant war. Liefert die geänderten Entwürfe und wie viele Posts offen blieben.
// Fehlt im Export eine Zahl (der Post steht nur in einer der beiden Tabellen), bleibt die bisherige stehen.
export function zahlenZuordnen(entwuerfe, zahlen) {
  const liste = (entwuerfe || []).filter((d) => d && Array.isArray(d.varianten));
  const vergeben = new Set(); const zugeordnet = []; let offen = 0;
  for (const z of zahlen || []) {
    let d = liste.find((x) => !vergeben.has(x.id) && linkedinPostId(x.linkedinUrl) === z.id);
    if (!d && z.datum) {
      const kandidaten = liste.filter((x) => !vergeben.has(x.id) && x.gepostet && !x.linkedinUrl && x.geplant === z.datum);
      if (kandidaten.length === 1) d = kandidaten[0];
    }
    if (!d) { offen++; continue; }
    vergeben.add(d.id);
    const e = d.ergebnis || {};
    zugeordnet.push({ ...d, gepostet: true, linkedinUrl: d.linkedinUrl || z.url,
      ergebnis: { variante: Number(e.variante) || 0, reaktionen: anzahl(e.reaktionen), kommentare: anzahl(e.kommentare), aufrufe: z.impressionen || anzahl(e.aufrufe), interaktionen: z.interaktionen || anzahl(e.interaktionen) } });
  }
  return { zugeordnet, offen };
}

// ---------- Eigenes Foto ----------
// Quadratischer Ausschnitt aus der Mitte des Fotos
export function fotoAusschnitt(breite, hoehe) {
  if (!(breite > 0 && hoehe > 0)) return null;
  const s = Math.min(breite, hoehe);
  return { sx: Math.round((breite - s) / 2), sy: Math.round((hoehe - s) / 2), sw: s, sh: s };
}

// ---------- Wochenstart-Autopilot ----------
export function wochenStart(heute) {
  const t = alsZeit(heute);
  return alsDatum(t - ((new Date(t).getUTCDay() + 6) % 7) * TAG);
}
// Fällig, wenn eingeschaltet und noch kein Entwurf dieser Woche vom Autopilot stammt. Die Entwürfe liegen bei
// Docker auf dem Server, so läuft er auch mit mehreren Geräten nur einmal pro Woche.
export function autopilotFaellig(einstellungen, entwuerfe, heute) {
  const woche = wochenStart(heute);
  return normEinstellungen(einstellungen).autopilot === 'an' && !(entwuerfe || []).some((d) => d && d.autopilot === woche);
}
// Themen gelten für die Woche, in der sie gesucht wurden. Ältere sind nicht mehr aktuell.
export function themenAktuell(themen, stand, heute) {
  return Array.isArray(themen) && stand && stand >= wochenStart(heute) ? themen : [];
}
// Zuerst offene Ideen, dann Themen, zu denen es noch keinen Entwurf gibt
export function autopilotQuellen(ideen, themen, wieViele, entwuerfe = []) {
  const titel = (t) => String(t || '').trim().toLowerCase().slice(0, 80);
  const da = new Set((entwuerfe || []).flatMap((d) => (d ? [titel(d.titel), d.quelle && d.quelle.url] : [])).filter(Boolean));
  const frei = (themen || []).filter((t) => !da.has(titel(t.titel)) && !(t.quelle_url && da.has(t.quelle_url)));
  return [...offeneIdeen(ideen).map((idee) => ({ idee })), ...frei.map((thema) => ({ thema }))].slice(0, wieViele);
}
// Wiederkehrender Termin jeden Montag um 8 Uhr: Woche planen, Entwürfe ansehen
export function baueWochenIcs(heute, jetzt) {
  const stempel = String(jetzt).replace(/[-:]/g, '').replace(/\.\d+/, '');
  const tag = alsDatum(alsZeit(wochenStart(heute)) + 7 * TAG).replace(/-/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//flexunite//LinkedIn Post Generator//DE',
    'BEGIN:VEVENT', 'UID:wochenstart@linkedin-post-generator', `DTSTAMP:${stempel}`, `DTSTART:${tag}T080000`, `DTEND:${tag}T081500`,
    'RRULE:FREQ=WEEKLY;BYDAY=MO', 'SUMMARY:LinkedIn-Woche planen', 'DESCRIPTION:Entwürfe der Woche im LinkedIn Post Generator ansehen und einplanen',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:LinkedIn-Woche planen', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
