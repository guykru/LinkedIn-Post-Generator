// Aufrufe der eigenen Routen aus dem Browser.
export interface ApiFehler { fehler: string; meldung: string; link?: string }
export type Ergebnis<T> = { ok: true; daten: T } | { ok: false; fehler: ApiFehler };

const NETZ: ApiFehler = { fehler: 'unbekannt', meldung: 'Die Verbindung hat nicht geklappt. Versuche es noch einmal.' };

async function fehlerAus(r: Response): Promise<ApiFehler> {
  try {
    const j = await r.json();
    if (j && typeof j.meldung === 'string') return { fehler: String(j.fehler), meldung: j.meldung, link: typeof j.link === 'string' && j.link.startsWith('/') && !j.link.startsWith('//') ? j.link : undefined };
  } catch { /* unten */ }
  return r.status === 401 ? { fehler: 'nicht_angemeldet', meldung: 'Du bist nicht mehr angemeldet. Lade die Seite neu.' } : NETZ;
}

export async function ruf<T>(pfad: string, body?: unknown, method = 'POST'): Promise<Ergebnis<T>> {
  try {
    const r = await fetch(pfad, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) return { ok: false, fehler: await fehlerAus(r) };
    return { ok: true, daten: (await r.json()) as T };
  } catch {
    return { ok: false, fehler: NETZ };
  }
}

/** Liest eine Textantwort stückweise. beiText bekommt jeweils den ganzen bisherigen Text. */
export async function rufStrom(pfad: string, body: unknown, beiText: (bisher: string) => void): Promise<Ergebnis<string>> {
  try {
    const r = await fetch(pfad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok || !r.body) return { ok: false, fehler: await fehlerAus(r) };
    const leser = r.body.getReader();
    const dec = new TextDecoder();
    let alles = '';
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      alles += dec.decode(value, { stream: true });
      beiText(alles);
    }
    alles += dec.decode();
    return { ok: true, daten: alles.trim() };
  } catch {
    return { ok: false, fehler: NETZ };
  }
}
