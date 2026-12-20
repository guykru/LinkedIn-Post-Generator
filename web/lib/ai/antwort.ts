import { quellenAusAntwort } from '@/lib/post-logic';

// Wertet aus, wie eine Antwort von Claude endet. Ohne Netz und ohne SDK, damit es mit erfundenen Antworten testbar ist.
// Dieselben Regeln wie in server/server.js: pausierte Suche fortsetzen, abgeschnittene und abgelehnte Antworten melden.

export type Abbruchgrund = 'zu_lang' | 'abgelehnt' | 'suche_zu_lang';
export class KiAbbruch extends Error {
  constructor(public grund: Abbruchgrund) { super('Antwort von Claude unvollständig: ' + grund); this.name = 'KiAbbruch'; }
}

export interface Block { type: string; text?: string }
export interface Nachricht { content: Block[]; stop_reason: string | null; container?: { id: string } | null }
export type Nachrichten = { role: 'user' | 'assistant'; content: unknown }[];

const MAX_FORTSETZUNGEN = 5;

/** Wirft, wenn eine Antwort nicht regulär zu Ende ging. */
export function pruefeEnde(stopReason: string | null | undefined): void {
  if (stopReason === 'max_tokens') throw new KiAbbruch('zu_lang');
  if (stopReason === 'refusal') throw new KiAbbruch('abgelehnt');
}

/** Nur der Text nach dem letzten Werkzeugschritt zählt, davor stehen höchstens Zwischenbemerkungen. */
function antwortText(content: Block[]): string {
  const letzter = content.findLastIndex((b) => b.type === 'server_tool_use' || b.type.endsWith('_tool_result'));
  return content.slice(letzter + 1).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
}

/**
 * Ruft Claude und setzt eine pausierte Websuche fort, bis die Antwort fertig ist.
 * quellen bekommt die Adressen, die die Websuche geliefert hat (zum Prüfen der Quellen-Links).
 */
export async function mitFortsetzung(rufe: (messages: Nachrichten, container?: string) => Promise<Nachricht>, prompt: string, quellen: string[] = []): Promise<string> {
  let messages: Nachrichten = [{ role: 'user', content: prompt }];
  let container: string | undefined;
  const alles: Block[] = [];
  for (let i = 0; i <= MAX_FORTSETZUNGEN; i++) {
    const antwort = await rufe(messages, container);
    alles.push(...antwort.content);
    if (antwort.stop_reason === 'pause_turn') {
      messages = [...messages, { role: 'assistant', content: antwort.content }];
      if (antwort.container) container = antwort.container.id;
      continue;
    }
    pruefeEnde(antwort.stop_reason);
    quellen.push(...quellenAusAntwort(alles));
    return antwortText(alles);
  }
  throw new KiAbbruch('suche_zu_lang');
}

/** Tokens und Websuchen eines Aufrufs, über alle Fortsetzungen summiert. */
export interface Verbrauch { eingabe: number; ausgabe: number; suchen: number }

/** Was die Schnittstelle als Verbrauch meldet. Fehlende Werte zählen als null. */
export interface Nutzung {
  input_tokens?: number | null; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null;
  output_tokens?: number | null; server_tool_use?: { web_search_requests?: number | null } | null;
}

export const leererVerbrauch = (): Verbrauch => ({ eingabe: 0, ausgabe: 0, suchen: 0 });
export const hatVerbraucht = (v: Verbrauch): boolean => v.eingabe + v.ausgabe + v.suchen > 0;

/**
 * Zählt die Nutzung einer Antwort zum Verbrauch dazu. Die Schnittstelle meldet output_tokens erst am Ende vollständig:
 * Bei einem Abbruch zählt darum das Grössere aus der Meldung und einer Schätzung aus den schon gestreamten Zeichen
 * (rund 4 Zeichen je Token).
 */
export function bucheVerbrauch(v: Verbrauch, u: Nutzung | null | undefined, geschriebeneZeichen = 0): void {
  v.eingabe += (u?.input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0);
  v.ausgabe += Math.max(u?.output_tokens ?? 0, Math.ceil(geschriebeneZeichen / 4));
  v.suchen += u?.server_tool_use?.web_search_requests ?? 0;
}
