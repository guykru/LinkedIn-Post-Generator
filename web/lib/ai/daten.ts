import 'server-only';
import { supabaseAufServer, type Mitgliedschaft, type Rolle } from '@/lib/supabase/server';
import type { Variante } from '@/lib/post-logic';
import type { Daten, GespeicherterEntwurf } from './typen';

function pruefe<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error('Datenbankabfrage fehlgeschlagen');
  return r.data;
}

/** Datenzugang mit den Rechten der angemeldeten Person. Die Zugriffsregeln der Datenbank entscheiden. */
/**
 * Der Supabase-Zugang wird einmal am Anfang der Anfrage angelegt. Beim Überarbeiten wird erst nach dem
 * Ende des Stroms gespeichert, dann sind die Cookies der Anfrage nicht mehr lesbar.
 */
export async function supabaseDaten(): Promise<Daten> {
  const db = await supabaseAufServer();
  const { data: auth } = await db.auth.getUser();
  const user = auth.user ? { id: auth.user.id, email: auth.user.email ?? '' } : null;
  let mitglied: Mitgliedschaft | null = null;
  if (user) {
    const { data } = await db.from('mitglieder').select('firma_id, rolle').eq('user_id', user.id).maybeSingle();
    if (data) mitglied = { firmaId: data.firma_id as string, rolle: data.rolle as Rolle };
  }
  return {
    user: async () => user,
    mitgliedschaft: async () => mitglied,
    async chiffre() {
      return pruefe(await db.rpc('firmenschluessel_chiffre')) as string | null;
    },
    async profil(firmaId) {
      const p = pruefe(await db.from('firmenprofile').select('was, wen, tabu').eq('firma_id', firmaId).maybeSingle());
      const s = pruefe(await db.from('personen').select('stil').eq('user_id', user?.id ?? '').maybeSingle());
      return { profil: { was: p?.was ?? '', wen: p?.wen ?? '', tabu: p?.tabu ?? '' }, stil: s?.stil ?? '' };
    },
    async buchen(firmaId) {
      const zeilen = pruefe(await db.rpc('verbrauch_buchen', { p_firma: firmaId })) as { erlaubt: boolean; posts: number; limit_pro_person: number }[];
      const z = zeilen[0];
      return { erlaubt: z.erlaubt, posts: z.posts, limit: z.limit_pro_person };
    },
    async zuruecknehmen(firmaId) {
      pruefe(await db.rpc('verbrauch_zuruecknehmen', { p_firma: firmaId }));
    },
    async entwurfSpeichern(e, firmaId) {
      const z = pruefe(await db.from('entwuerfe')
        .insert({ user_id: user!.id, firma_id: firmaId, titel: e.titel, ton: e.ton, varianten: e.varianten, pruefen: e.pruefen, quelle: e.quelle })
        .select('id').single());
      return z!.id as string;
    },
    async entwurfLaden(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const z = pruefe(await db.from('entwuerfe').select('id, titel, ton, varianten, pruefen, quelle, ueberarbeitungen').eq('id', id).maybeSingle());
      return (z as GespeicherterEntwurf | null) ?? null;
    },
    async entwurfAktualisieren(id, varianten: Variante[], ueberarbeitungen) {
      pruefe(await db.from('entwuerfe').update({ varianten, ueberarbeitungen }).eq('id', id));
    },
    async themenLaden(branche, woche) {
      return pruefe(await db.from('themen').select('themen, ohne_suche').eq('branche', branche).eq('woche', woche).maybeSingle());
    },
    async themenSpeichern(branche, woche, themen, ohneSuche) {
      pruefe(await db.rpc('themen_speichern', { p_branche: branche, p_woche: woche, p_themen: themen, p_ohne_suche: ohneSuche }));
    },
    async schluesselSetzen(chiffre, endung) {
      pruefe(await db.rpc('firmenschluessel_setzen', { p_chiffre: chiffre, p_endung: endung }));
    },
    async schluesselEntfernen() {
      pruefe(await db.rpc('firmenschluessel_entfernen'));
    },
    async limitSetzen(limit) {
      pruefe(await db.rpc('limit_setzen', { p_limit: limit }));
    },
  };
}
