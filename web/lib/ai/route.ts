import 'server-only';
import { kiMitSchluessel } from './client';
import { supabaseDaten } from './daten';
import type { Antwort, Umfeld } from './typen';

async function koerper(request: Request): Promise<unknown> {
  try {
    const text = await request.text();
    if (text.length > 60_000) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function alsResponse(a: Antwort): Response {
  if (!a.strom) return Response.json(a.body, { status: a.status, headers: { 'Cache-Control': 'no-store' } });
  const teile = a.strom[Symbol.asyncIterator]();
  const enc = new TextEncoder();
  const strom = new ReadableStream<Uint8Array>({
    async pull(steuerung) {
      try {
        const n = await teile.next();
        if (n.done) steuerung.close();
        else steuerung.enqueue(enc.encode(n.value));
      } catch {
        steuerung.error(new Error('abgebrochen'));
      }
    },
    async cancel() {
      try { await teile.return?.(); } catch { /* schon beendet */ }
    },
  });
  return new Response(strom, { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
}

/** Führt einen Ablauf aus. Fehlertexte werden nie ausgegeben oder protokolliert, sie könnten Geheimes enthalten. */
export async function ausfuehren(request: Request, ablauf: (u: Umfeld, eingabe: unknown) => Promise<Antwort>): Promise<Response> {
  try {
    const umfeld: Umfeld = { daten: await supabaseDaten(), ki: kiMitSchluessel, secret: process.env.KEY_ENCRYPTION_SECRET ?? '', heute: new Date() };
    return alsResponse(await ablauf(umfeld, await koerper(request)));
  } catch (e) {
    console.error('Route fehlgeschlagen:', e instanceof Error ? e.name : 'unbekannt');
    return Response.json({ fehler: 'unbekannt', meldung: 'Das hat nicht geklappt. Versuche es noch einmal.' }, { status: 500 });
  }
}
