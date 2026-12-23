import { supabaseAufServer } from '@/lib/supabase/server';
import { ENTWURF_KURZ, heuteZuerich, type EntwurfKurz } from '@/lib/entwurf-kurz';
import { Kalender, type MixEintrag } from '@/components/kalender';

export default async function KalenderSeite() {
  const db = await supabaseAufServer();
  const [{ data }, mix] = await Promise.all([
    db.from('entwuerfe').select(ENTWURF_KURZ).eq('gepostet', false).order('erstellt', { ascending: false }).limit(100),
    // Für den Themen-Mix: auch gepostete, nur was eingeplant oder gepostet ist
    db.from('entwuerfe').select('erstellt, geplant, gepostet, angebot, saeule').or('gepostet.eq.true,geplant.not.is.null').order('erstellt', { ascending: false }).limit(50),
  ]);
  return <Kalender entwuerfe={(data ?? []) as EntwurfKurz[]} heute={heuteZuerich()} mixQuelle={(mix.data ?? []) as MixEintrag[]} />;
}
