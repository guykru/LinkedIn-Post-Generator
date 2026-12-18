import 'server-only';
import { getMitgliedschaft, supabaseAufServer } from '@/lib/supabase/server';
import { normEinstellungen, type Einstellungen } from '@/lib/post-logic';

/** Die geprüften Schreibvorgaben der eigenen Firma, ohne Firma die Vorgabewerte. */
export async function ladeVorgaben(): Promise<Einstellungen> {
  const m = await getMitgliedschaft();
  if (!m) return normEinstellungen(null);
  const db = await supabaseAufServer();
  const { data } = await db.from('firmenprofile').select('einstellungen').eq('firma_id', m.firmaId).maybeSingle();
  return normEinstellungen(data?.einstellungen);
}
