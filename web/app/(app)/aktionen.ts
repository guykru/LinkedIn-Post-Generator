'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getMitgliedschaft, getUser, supabaseAufServer } from '@/lib/supabase/server';
import { BILDZEILE_MAX, clip, normEinstellungen, ohneEszett, type Variante } from '@/lib/post-logic';

export type Meldung = { fehler: string | null; ok?: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function firmaAnlegen(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const name = String(daten.get('name') ?? '').trim().slice(0, 120);
  if (!name) return { fehler: 'Gib den Namen deiner Firma ein.' };
  const db = await supabaseAufServer();
  const { error } = await db.rpc('firma_anlegen', { name });
  if (error) return { fehler: 'Die Firma konnte nicht angelegt werden. Versuche es noch einmal.' };
  redirect('/');
}

export async function abmelden() {
  const db = await supabaseAufServer();
  await db.auth.signOut();
  redirect('/anmelden');
}

export async function entwurfLoeschen(daten: FormData) {
  const id = String(daten.get('id') ?? '');
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('entwuerfe').delete().eq('id', id);
  revalidatePath('/entwuerfe');
}

export async function bildzeileSpeichern(id: string, nr: number, zeile: string): Promise<void> {
  if (!UUID.test(id) || ![0, 1, 2].includes(nr)) return;
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select('varianten').eq('id', id).maybeSingle();
  const varianten = data?.varianten as Variante[] | undefined;
  if (!Array.isArray(varianten) || !varianten[nr]) return;
  varianten[nr] = { ...varianten[nr], bildzeile: ohneEszett(String(zeile)).slice(0, BILDZEILE_MAX) };
  await db.from('entwuerfe').update({ varianten }).eq('id', id);
}

export async function profilSpeichern(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const user = await getUser();
  const m = await getMitgliedschaft();
  if (!user || !m) return { fehler: 'Du bist nicht mehr angemeldet.' };
  const db = await supabaseAufServer();
  const feld = (n: string) => ohneEszett(clip(String(daten.get(n) ?? '')));
  if (m.rolle === 'verwalter') {
    const { error } = await db.from('firmenprofile').update({ was: feld('was'), wen: feld('wen'), tabu: feld('tabu') }).eq('firma_id', m.firmaId);
    if (error) return { fehler: 'Das Firmenprofil konnte nicht gespeichert werden.' };
  }
  const { error } = await db.from('personen').upsert({ user_id: user.id, stil: feld('stil') }, { onConflict: 'user_id' });
  if (error) return { fehler: 'Deine Stilvorlage konnte nicht gespeichert werden.' };
  revalidatePath('/profil');
  return { fehler: null, ok: 'Profil gespeichert.' };
}

export async function einladen(_vorher: Meldung, daten: FormData): Promise<Meldung> {
  const m = await getMitgliedschaft();
  if (!m || m.rolle !== 'verwalter') return { fehler: 'Das dürfen nur Verwalter.' };
  const email = String(daten.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { fehler: 'Das ist keine gültige E-Mail-Adresse.' };
  const rolle = daten.get('rolle') === 'verwalter' ? 'verwalter' : 'mitglied';
  const db = await supabaseAufServer();
  const { error } = await db.from('einladungen').insert({ firma_id: m.firmaId, email, rolle });
  if (error) return { fehler: 'Die Einladung konnte nicht angelegt werden. Vielleicht ist die Person schon eingeladen.' };
  revalidatePath('/einstellungen');
  return { fehler: null, ok: `${email} ist eingeladen. Die Person meldet sich mit dieser Adresse an und gehört dann zu eurer Firma.` };
}

export async function einladungLoeschen(daten: FormData) {
  const id = String(daten.get('id') ?? '');
  if (!UUID.test(id)) return;
  const db = await supabaseAufServer();
  await db.from('einladungen').delete().eq('id', id);
  revalidatePath('/einstellungen');
}

export async function firmaVerlassen(): Promise<Meldung> {
  const db = await supabaseAufServer();
  const { error } = await db.rpc('firma_verlassen');
  if (error) return { fehler: 'Das hat nicht geklappt. Der letzte Verwalter kann die Firma nicht verlassen.' };
  redirect('/');
}

/** Schreibvorgaben der Firma. Nur Verwalter. Jeder Wert wird geprüft, Unbekanntes fällt weg. */
export async function einstellungenSpeichern(werte: Record<string, unknown>): Promise<Meldung> {
  const m = await getMitgliedschaft();
  if (!m || m.rolle !== 'verwalter') return { fehler: 'Das dürfen nur Verwalter.' };
  const einstellungen = ohneEszett(normEinstellungen(werte));
  const db = await supabaseAufServer();
  const { error } = await db.from('firmenprofile').update({ einstellungen }).eq('firma_id', m.firmaId);
  if (error) return { fehler: 'Die Einstellungen konnten nicht gespeichert werden.' };
  revalidatePath('/einstellungen');
  return { fehler: null, ok: 'Gespeichert. Die Vorgaben gelten ab dem nächsten Post für alle in eurer Firma.' };
}
