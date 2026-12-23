import { Generator } from '@/components/generator';
import { ladeVorgaben } from '@/lib/vorgaben';
import { supabaseAufServer } from '@/lib/supabase/server';
import { heuteZuerich } from '@/lib/entwurf-kurz';
import { wochenStart, type Idee } from '@/lib/post-logic';

export default async function NeuerPost({ searchParams }: PageProps<'/'>) {
  const { idee } = await searchParams;
  const db = await supabaseAufServer();
  const woche = wochenStart(heuteZuerich());
  const [ideen, dieseWoche, vorgaben] = await Promise.all([
    db.from('ideen').select('id, text, erstellt').is('verwendet', null).order('erstellt', { ascending: true }).limit(20),
    db.from('entwuerfe').select('id, titel, geplant').eq('autopilot', woche).order('erstellt', { ascending: true }).limit(5),
    ladeVorgaben(),
  ]);
  const offen = (ideen.data ?? []) as Idee[];
  const gewaehlt = typeof idee === 'string' ? offen.find((i) => i.id === idee) ?? null : null;
  return (
    <Generator key={gewaehlt?.id ?? 'neu'} vorgaben={vorgaben} ideen={offen.slice(0, 3)} idee={gewaehlt}
      woche={(dieseWoche.data ?? []) as { id: string; titel: string; geplant: string | null }[]} />
  );
}
