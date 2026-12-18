import { supabaseAufServer } from '@/lib/supabase/server';
import { ENTWURF_KURZ, heuteZuerich, type EntwurfKurz } from '@/lib/entwurf-kurz';
import { Kalender } from '@/components/kalender';

export default async function KalenderSeite() {
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select(ENTWURF_KURZ).eq('gepostet', false).order('erstellt', { ascending: false }).limit(100);
  return <Kalender entwuerfe={(data ?? []) as EntwurfKurz[]} heute={heuteZuerich()} />;
}
