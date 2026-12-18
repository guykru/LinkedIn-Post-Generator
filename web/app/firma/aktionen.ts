'use server';
import { redirect } from 'next/navigation';
import { supabaseAufServer } from '@/lib/supabase/server';

export async function firmaAnlegen(_vorher: { fehler: string | null }, daten: FormData): Promise<{ fehler: string | null }> {
  const name = String(daten.get('name') ?? '').trim().slice(0, 120);
  if (!name) return { fehler: 'Gib den Namen deiner Firma ein.' };
  const supabase = await supabaseAufServer();
  const { error } = await supabase.rpc('firma_anlegen', { name });
  if (error) return { fehler: 'Die Firma konnte nicht angelegt werden. Versuche es noch einmal.' };
  redirect('/');
}
