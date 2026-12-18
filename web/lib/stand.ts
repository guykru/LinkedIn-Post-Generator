import 'server-only';
import { supabaseAufServer } from '@/lib/supabase/server';

export interface Stand { posts: number; limit: number; endung: string | null }

export async function ladeStand(): Promise<Stand> {
  const db = await supabaseAufServer();
  const { data } = await db.rpc('mein_stand');
  const z = (Array.isArray(data) ? data[0] : data) as { posts: number; limit_pro_person: number; endung: string | null } | undefined;
  return { posts: z?.posts ?? 0, limit: z?.limit_pro_person ?? 30, endung: z?.endung ?? null };
}
