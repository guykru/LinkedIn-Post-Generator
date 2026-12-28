import 'server-only';
import { supabaseAufServer, type Mitgliedschaft, type Rolle } from '@/lib/supabase/server';
import { normEinstellungen } from '@/lib/post-logic';
import type { Daten, GespeicherterEntwurf, Lernstoff } from './typen';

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
      const p = pruefe(await db.from('firmenprofile').select('was, wen, tabu, einstellungen').eq('firma_id', firmaId).maybeSingle());
      const s = pruefe(await db.from('personen').select('stil').eq('user_id', user?.id ?? '').maybeSingle());
      return { profil: { was: p?.was ?? '', wen: p?.wen ?? '', tabu: p?.tabu ?? '' }, stil: s?.stil ?? '', einstellungen: normEinstellungen(p?.einstellungen) };
    },
    async buchen(firmaId) {
      const zeilen = pruefe(await db.rpc('verbrauch_buchen', { p_firma: firmaId })) as { erlaubt: boolean; posts: number; limit_pro_person: number; buchung: string | null }[];
      const z = zeilen[0];
      return { erlaubt: z.erlaubt, posts: z.posts, limit: z.limit_pro_person, buchung: z.buchung };
    },
    async zuruecknehmen(buchung) {
      pruefe(await db.rpc('verbrauch_zuruecknehmen', { p_buchung: buchung }));
    },
    async entwurfSpeichern(e, buchung) {
      return pruefe(await db.rpc('entwurf_speichern', {
        p_buchung: buchung, p_titel: e.titel, p_ton: e.ton, p_varianten: e.varianten, p_pruefen: e.pruefen, p_quelle: e.quelle,
        p_extra: { serie: e.serie ?? null, angebot: e.angebot ?? null, aus_notiz: !!e.ausNotiz, saeule: e.saeule ?? null, autopilot: e.autopilot ?? null, geplant: e.geplant ?? null },
      })) as string;
    },
    async entwurfLaden(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const z = pruefe(await db.from('entwuerfe').select('id, titel, ton, varianten, pruefen, quelle, angebot, ueberarbeitungen').eq('id', id).maybeSingle());
      return (z as GespeicherterEntwurf | null) ?? null;
    },
    async lernstoff() {
      const z = pruefe(await db.from('entwuerfe').select('serie, ergebnis, varianten, gepostet').eq('user_id', user?.id ?? '').order('erstellt', { ascending: false }).limit(200));
      return (z ?? []) as Lernstoff[];
    },
    async ueberarbeitungZaehlen(id) {
      return pruefe(await db.rpc('ueberarbeitung_zaehlen', { p_entwurf: id })) === true;
    },
    async varianteAendern(id, nr, setzen, entfernen = []) {
      pruefe(await db.rpc('variante_aendern', { p_entwurf: id, p_nr: nr, p_setzen: setzen, p_entfernen: entfernen }));
    },
    async themenLaden(branche, woche, fokus) {
      return pruefe(await db.from('themen').select('themen, ohne_suche, signatur').eq('branche', branche).eq('woche', woche).eq('fokus', fokus).maybeSingle());
    },
    async themenSpeichern(branche, woche, fokus, themen, ohneSuche, signatur, schloss) {
      pruefe(await db.rpc('themen_speichern', { p_branche: branche, p_woche: woche, p_fokus: fokus, p_themen: themen, p_ohne_suche: ohneSuche, p_signatur: signatur, p_schloss: schloss }));
    },
    async budget(firmaId) {
      const z = (pruefe(await db.rpc('budget_pruefen', { p_firma: firmaId })) as { erreicht: boolean; budget_usd: number | string }[])[0];
      return { erreicht: !!z?.erreicht, budget: Number(z?.budget_usd ?? 50) };
    },
    async kostenBuchen(firmaId, v, usd) {
      pruefe(await db.rpc('kosten_buchen', { p_firma: firmaId, p_eingabe: v.eingabe, p_ausgabe: v.ausgabe, p_suchen: v.suchen, p_usd: Number(usd.toFixed(6)) }));
    },
    async hilfeBuchen(firmaId) {
      const z = (pruefe(await db.rpc('hilfe_buchen', { p_firma: firmaId })) as { erlaubt: boolean; limit_pro_tag: number }[])[0];
      return { erlaubt: z.erlaubt, limit: z.limit_pro_tag };
    },
    async ueberarbeitungZuruecknehmen(id, schloss) {
      pruefe(await db.rpc('ueberarbeitung_zuruecknehmen', { p_entwurf: id, p_schloss: schloss }));
    },
    async schluesselSetzen(chiffre, endung, themenSchloss) {
      pruefe(await db.rpc('firmenschluessel_setzen', { p_chiffre: chiffre, p_endung: endung, p_themen_schloss: themenSchloss }));
    },
    async schluesselEntfernen() {
      pruefe(await db.rpc('firmenschluessel_entfernen'));
    },
    async limitSetzen(limit) {
      pruefe(await db.rpc('limit_setzen', { p_limit: limit }));
    },
    async kostenrahmenSetzen(budgetUsd, hilfenProTag) {
      pruefe(await db.rpc('kostenrahmen_setzen', { p_budget: budgetUsd, p_hilfen: hilfenProTag }));
    },
    async offeneIdeen() {
      const z = pruefe(await db.from('ideen').select('id, text, erstellt, verwendet').is('verwendet', null).order('erstellt', { ascending: true }).limit(20));
      return (z ?? []) as { id: string; text: string; erstellt: string }[];
    },
    async ideeVerwendet(id, tag) {
      pruefe(await db.from('ideen').update({ verwendet: tag }).eq('id', id));
    },
    async autopilotEntwuerfe(woche) {
      const r = await db.from('entwuerfe').select('id', { count: 'exact', head: true }).eq('user_id', user?.id ?? '').eq('autopilot', woche);
      if (r.error) throw new Error('Datenbankabfrage fehlgeschlagen');
      return r.count ?? 0;
    },
    async autopilotBeginnen(woche) {
      return pruefe(await db.rpc('autopilot_beginnen', { p_woche: woche })) === true;
    },
    async autopilotThemen(woche, themen, wieViele) {
      const stellen = pruefe(await db.rpc('autopilot_themen', { p_woche: woche, p_themen: themen.map((t) => ({ titel: t.titel, url: t.quelle_url })), p_anzahl: wieViele })) as number[] | null;
      return (stellen ?? []).map((i) => themen[i]).filter(Boolean);
    },
    async geplanteTage() {
      const z = pruefe(await db.from('entwuerfe').select('geplant').eq('user_id', user?.id ?? '').eq('gepostet', false).not('geplant', 'is', null).limit(200));
      return ((z ?? []) as { geplant: string }[]).map((x) => x.geplant);
    },
    async boostSpeichern(id, ideen) {
      pruefe(await db.from('entwuerfe').update({ boost: ideen }).eq('id', id));
    },
  };
}
