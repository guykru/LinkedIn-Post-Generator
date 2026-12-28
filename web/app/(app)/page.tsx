import { Generator } from '@/components/generator';
import { ladeVorgaben } from '@/lib/vorgaben';
import { supabaseAufServer } from '@/lib/supabase/server';
import { heuteZuerich } from '@/lib/entwurf-kurz';
import { wochenStart, type Idee } from '@/lib/post-logic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NeuerPost({ searchParams }: PageProps<'/'>) {
  const { idee } = await searchParams;
  const db = await supabaseAufServer();
  const woche = wochenStart(heuteZuerich());
  const [ideen, dieseWoche, vorgaben, eine] = await Promise.all([
    db.from('ideen').select('id, text, erstellt').is('verwendet', null).order('erstellt', { ascending: true }).limit(3),
    db.from('entwuerfe').select('id, titel, geplant').eq('autopilot', woche).order('erstellt', { ascending: true }).limit(5),
    ladeVorgaben(),
    // Die gewählte Idee einzeln laden, sie kann auch die neueste von vielen sein
    typeof idee === 'string' && UUID.test(idee) ? db.from('ideen').select('id, text, erstellt').eq('id', idee).is('verwendet', null).maybeSingle() : null,
  ]);
  const offen = (ideen.data ?? []) as Idee[];
  const gewaehlt = (eine?.data ?? null) as Idee | null;
  return (
    <Generator key={gewaehlt?.id ?? 'neu'} vorgaben={vorgaben} ideen={offen} idee={gewaehlt}
      woche={(dieseWoche.data ?? []) as { id: string; titel: string; geplant: string | null }[]} />
  );
}
