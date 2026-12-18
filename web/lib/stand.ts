import 'server-only';
import { supabaseAufServer } from '@/lib/supabase/server';

export interface Stand { posts: number; limit: number; endung: string | null; hilfenHeute: number; hilfenProTag: number }

export async function ladeStand(): Promise<Stand> {
  const db = await supabaseAufServer();
  const { data } = await db.rpc('mein_stand');
  const z = (Array.isArray(data) ? data[0] : data) as
    { posts: number; limit_pro_person: number; endung: string | null; hilfen_heute?: number; hilfen_pro_tag?: number } | undefined;
  return { posts: z?.posts ?? 0, limit: z?.limit_pro_person ?? 30, endung: z?.endung ?? null, hilfenHeute: z?.hilfen_heute ?? 0, hilfenProTag: z?.hilfen_pro_tag ?? 40 };
}

export interface FirmaKosten { kostenUsd: number; budgetUsd: number; hilfenProTag: number }

/** Kosten der Firma in diesem Monat und der Kostenrahmen. Nur für Verwalter, sonst null. */
export async function ladeFirmaKosten(): Promise<FirmaKosten | null> {
  const db = await supabaseAufServer();
  const { data, error } = await db.rpc('firma_kosten');
  const z = (Array.isArray(data) ? data[0] : data) as { kosten_usd: number | string; budget_usd: number | string; hilfen_pro_tag: number } | undefined;
  if (error || !z) return null;
  return { kostenUsd: Number(z.kosten_usd), budgetUsd: Number(z.budget_usd), hilfenProTag: z.hilfen_pro_tag };
}

/** Betrag in USD mit zwei Stellen, zum Beispiel «12.40». */
export const usd = (n: number): string => (Number.isFinite(n) ? n : 0).toFixed(2);
