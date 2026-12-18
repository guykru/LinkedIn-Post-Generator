import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseUmgebung } from './umgebung';

export type Rolle = 'verwalter' | 'mitglied';
export type Mitgliedschaft = { firmaId: string; rolle: Rolle };

/** Supabase mit den Rechten der angemeldeten Person. Nie mit dem Service-Schlüssel. */
export async function supabaseAufServer() {
  const { url, anonKey } = supabaseUmgebung();
  const speicher = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => speicher.getAll(),
      setAll: (liste) => {
        try {
          for (const { name, value, options } of liste) speicher.set(name, value, options);
        } catch {
          // In Server-Komponenten sind Cookies nur lesbar. Die Sitzung erneuert proxy.ts.
        }
      },
    },
  });
}

export async function getUser(): Promise<{ id: string; email: string } | null> {
  const supabase = await supabaseAufServer();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? '' };
}

export async function getMitgliedschaft(): Promise<Mitgliedschaft | null> {
  const user = await getUser();
  if (!user) return null;
  const supabase = await supabaseAufServer();
  const { data } = await supabase.from('mitglieder').select('firma_id, rolle').eq('user_id', user.id).maybeSingle();
  if (!data) return null;
  return { firmaId: data.firma_id as string, rolle: data.rolle as Rolle };
}
