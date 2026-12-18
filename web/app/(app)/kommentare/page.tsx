import { supabaseAufServer } from '@/lib/supabase/server';
import { ENTWURF_KURZ, type EntwurfKurz } from '@/lib/entwurf-kurz';
import { KommentarHelfer } from '@/components/kommentar-helfer';

export default async function Kommentare({ searchParams }: PageProps<'/kommentare'>) {
  const { entwurf } = await searchParams;
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select(ENTWURF_KURZ).order('erstellt', { ascending: false }).limit(30);
  return <KommentarHelfer entwuerfe={(data ?? []) as EntwurfKurz[]} start={typeof entwurf === 'string' ? entwurf : ''} />;
}
