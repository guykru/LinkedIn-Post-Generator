// Alle eigenen Daten als JSON-Datei: Konto, Mitgliedschaft, Entwürfe und Ideen. Nur mit den Rechten der angemeldeten Person.
import { getUser, supabaseAufServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const user = await getUser();
  if (!user) return Response.json({ fehler: 'nicht_angemeldet', meldung: 'Melde dich an.' }, { status: 401 });
  const db = await supabaseAufServer();
  const mitgliedschaft = (await db.from('mitglieder').select('rolle, firmen(name)').eq('user_id', user.id).maybeSingle()).data;
  const entwuerfe = (await db.from('entwuerfe').select('*').eq('user_id', user.id).order('erstellt', { ascending: false })).data ?? [];
  const ideen = (await db.from('ideen').select('text, erstellt, verwendet').eq('user_id', user.id).order('erstellt', { ascending: false })).data ?? [];
  const verbrauch = (await db.from('verbrauch').select('monat, posts').eq('user_id', user.id)).data ?? [];
  const daten = {
    app: 'LinkedIn Post Generator',
    exportiert: new Date().toISOString(),
    konto: { email: user.email },
    firma: mitgliedschaft ? { name: (mitgliedschaft.firmen as { name?: string } | null)?.name ?? null, rolle: mitgliedschaft.rolle } : null,
    verbrauch,
    entwuerfe,
    ideen,
  };
  return new Response(JSON.stringify(daten, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="linkedin-post-generator-meine-daten-${daten.exportiert.slice(0, 10)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
}
