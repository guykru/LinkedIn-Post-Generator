// Reine Funktionen: Aufträge an die KI bauen und Antworten prüfen. Keine Oberfläche, kein Netz.
// Übernommen aus prototype/logic.js, Verhalten unverändert.

export interface Profil { was?: string; wen?: string; tabu?: string }
export interface Variante { titel: string; text: string; bildzeile: string }
export interface Thema { rubrik: string; titel: string; warum: string; quelle_titel: string; quelle_url: string | null }
export interface FrageAntwort { frage: string; antwort: string }
export type Ton = 'Fachlich' | 'Lustig' | 'Persönlich' | 'Provokant';
export type Laenge = 'Kurz' | 'Mittel' | 'Lang';
type Roh = Record<string, unknown> | null | undefined;

export const MAX_INPUT = 4000;
export const TOENE: Ton[] = ['Fachlich', 'Lustig', 'Persönlich', 'Provokant'];
export const LAENGEN: Laenge[] = ['Kurz', 'Mittel', 'Lang'];
export const BRANCHEN = ['IT und Infrastruktur'];

const LAENGE_TEXT: Record<string, string> = {
  Kurz: 'Kurz: 400 bis 600 Zeichen.',
  Mittel: 'Mittel: 800 bis 1200 Zeichen.',
  Lang: 'Lang: 1500 bis 2200 Zeichen.',
};

const TON_TEXT: Record<string, string> = {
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

const HANDWERK = [
  'Handwerk für LinkedIn:',
  '- Der erste Satz muss allein stehen können und neugierig machen.',
  '- Kurze Absätze mit Leerzeilen, keine Überschriften, kein Markdown, keine Sternchen.',
  '- Höchstens drei Hashtags am Ende, keine Emojis, ausser der Ton ist Lustig, dann höchstens eines.',
  '- Keine Werbefloskeln wie „Gamechanger“, „in der heutigen schnelllebigen Welt“, „Lass uns vernetzen“.',
  '- Schweizer Rechtschreibung: Verwende nie das Zeichen Eszett, schreibe immer „ss“ (heisst, gross, Strasse).',
  '- Schreibe auf Deutsch, in der Du-Form gegenüber Lesern, aus Sicht eines Technikers, nicht eines Verkäufers.',
  '- Ende mit einer echten Frage oder einem klaren Schlusssatz, nicht mit einem Verkaufsaufruf.',
].join('\n');

export function clip(v: unknown): string {
  return String(v ?? '').trim().slice(0, MAX_INPUT);
}

export function safeUrl(u: unknown): string | null {
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function profilBlock(profil?: Profil | null): string {
  const p = profil || {};
  return [
    'Firmenprofil:',
    `- Was die Firma macht: ${clip(p.was) || 'nicht angegeben'}`,
    `- Für wen: ${clip(p.wen) || 'nicht angegeben'}`,
    `- Tabu (diese Wörter und Themen nie verwenden): ${clip(p.tabu) || 'nichts angegeben'}`,
  ].join('\n');
}

export function buildQuestionsPrompt({ stichworte, ton, branche, profil }: { stichworte: string; ton: string; branche: string; profil?: Profil | null }): string {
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

export function parseQuestions(value: unknown): string[] {
  const v0 = value as Roh;
  const list: unknown[] | null = v0 && Array.isArray(v0.fragen) ? v0.fragen : null;
  if (!list) throw new Error('Die Antwort enthielt keine Fragen.');
  const fragen = list.slice(0, 3).map((f) => (typeof f === 'string' ? f.trim() : ''));
  if (fragen.length < 3 || fragen.some((f) => !f)) throw new Error('Die Antwort enthielt keine drei Fragen.');
  return fragen;
}

export interface PostEingabe { stichworte?: string; ton: string; laenge: string; branche: string; profil?: Profil | null; stil?: string; antworten?: FrageAntwort[]; thema?: Partial<Thema> | null; meinung?: string }

export function buildPostPrompt({ stichworte, ton, laenge, branche, profil, stil, antworten, thema, meinung }: PostEingabe): string {
  const parts: string[] = [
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
  parts.push('', EHRLICH, '', HANDWERK, '',
    'Zu jeder Variante gehört eine Bildzeile: die Kernaussage des Posts als Schlagzeile für ein Bild, höchstens 60 Zeichen, ohne Hashtags, ohne Anführungszeichen, ohne Punkt am Ende. Auch für sie gilt die Ehrlichkeitsregel.',
    'Erstelle zusätzlich eine Prüfliste: jede Zahl, jeder Name und jede Behauptung im Post, die der Nutzer vor dem Veröffentlichen prüfen sollte, je ein kurzer Satz. Nenne dabei, woher die Angabe stammt.',
    '',
    'Antworte nur mit JSON in genau dieser Form, ohne weiteren Text:',
    '{"varianten": [{"titel": "zwei bis drei Wörter", "text": "der Post", "bildzeile": "Schlagzeile für das Bild"}, {"titel": "...", "text": "...", "bildzeile": "..."}, {"titel": "...", "text": "...", "bildzeile": "..."}], "pruefen": ["Hinweis 1", "Hinweis 2"]}');
  return parts.join('\n');
}

export function parseVariants(value: unknown): { varianten: Variante[]; pruefen: string[] } {
  const v0 = value as Roh;
  const list: Roh[] | null = v0 && Array.isArray(v0.varianten) ? (v0.varianten as Roh[]) : null;
  if (!list) throw new Error('Die Antwort enthielt keine Varianten.');
  const varianten = list.slice(0, 3).map((v, i) => ({
    titel: v && typeof v.titel === 'string' && v.titel.trim() ? v.titel.trim() : `Variante ${i + 1}`,
    text: v && typeof v.text === 'string' ? v.text.trim() : '',
    bildzeile: bildzeileOderErsterSatz(v),
  }));
  if (varianten.length < 3 || varianten.some((v) => !v.text)) throw new Error('Die Antwort enthielt keine drei vollständigen Varianten.');
  const pruefen = Array.isArray(v0!.pruefen) ? (v0!.pruefen as unknown[]).filter((p): p is string => typeof p === 'string' && !!p.trim()).map((p) => p.trim()) : [];
  return { varianten, pruefen };
}

export function buildTopicsPrompt({ branche, heute }: { branche: string; heute: string }): string {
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

export function parseTopics(value: unknown): Thema[] {
  const v0 = value as Roh;
  const list: unknown[] | null = v0 && Array.isArray(v0.themen) ? v0.themen : null;
  if (!list) throw new Error('Die Antwort enthielt keine Themen.');
  const themen = list
    .filter((t): t is Record<string, unknown> & { titel: string } => !!t && typeof t === 'object' && typeof (t as Record<string, unknown>).titel === 'string' && !!((t as Record<string, unknown>).titel as string).trim())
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

export function buildRefinePrompt({ text, wunsch, profil }: { text: string; wunsch: string; profil?: Profil | null }): string {
  return [
    'Überarbeite diesen LinkedIn-Post nach dem Wunsch des Nutzers. Inhalt und Fakten bleiben gleich.',
    `Wunsch: ${clip(wunsch)}`,
    profilBlock(profil),
    '',
    EHRLICH,
    '',
    HANDWERK,
    '',
    `Der Post:\n<post>\n${clip(text)}\n</post>`,
    '',
    'Antworte nur mit dem überarbeiteten Post als reinem Text, ohne Einleitung und ohne Anführungszeichen.',
  ].join('\n');
}

// Holt ein JSON-Objekt aus einer Textantwort, auch wenn drumherum Text oder ein Codeblock steht.
export function extractJson(text: unknown): unknown {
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
export function ohneEszett<T>(value: T): T {
  if (typeof value === 'string') return value.replace(/\u00df/g, 'ss').replace(/\u1e9e/g, 'SS') as T;
  if (Array.isArray(value)) return value.map((v) => ohneEszett(v)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, ohneEszett(v)])) as T;
  return value;
}

export const BILDZEILE_MAX = 90;

// Die Bildzeile der KI, sonst der erste Satz des Posts, immer auf BILDZEILE_MAX gekürzt.
export function bildzeileOderErsterSatz(v: Roh): string {
  const own = v && typeof v.bildzeile === 'string' ? v.bildzeile.trim() : '';
  const text = v && typeof v.text === 'string' ? v.text.trim() : '';
  let line = own || (text.split(/(?<=[.!?])\s|\n/)[0] || '').trim();
  if (line.length > BILDZEILE_MAX) line = line.slice(0, BILDZEILE_MAX - 1).trimEnd() + '…';
  return line;
}

// Bricht Text in Zeilen um. measure(text) liefert die Breite, maxWidth ist die erlaubte Breite.
// Ein einzelnes Wort, das breiter ist als die Zeile, bekommt eine eigene Zeile.
export function wrapText(text: unknown, maxWidth: number, measure: (t: string) => number): string[] {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? line + ' ' + word : word;
    if (line && measure(next) > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
