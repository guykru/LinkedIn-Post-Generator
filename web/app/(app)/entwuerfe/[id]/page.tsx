import { notFound } from 'next/navigation';
import { supabaseAufServer } from '@/lib/supabase/server';
import { Ergebnis, type EntwurfAnsicht } from '@/components/ergebnis';
import { ladeVorgaben } from '@/lib/vorgaben';

export default async function Entwurf({ params }: PageProps<'/entwuerfe/[id]'>) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select('id, varianten, pruefen, quelle, serie, angebot, aus_notiz, saeule, linkedin_url, boost').eq('id', id).maybeSingle();
  if (!data) notFound();
  return <Ergebnis entwurf={{ ...(data as EntwurfAnsicht), ausNotiz: !!data.aus_notiz, linkedinUrl: data.linkedin_url as string | null, boost: data.boost as string[] | null }} vorgaben={await ladeVorgaben()} />;
}
