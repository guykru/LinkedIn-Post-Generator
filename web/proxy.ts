import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { umleitung } from '@/lib/auth/wegweiser';

// Erneuert die Sitzung und leitet Unangemeldete zur Anmeldung.
export async function proxy(request: NextRequest) {
  let antwort = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (liste) => {
        for (const { name, value } of liste) request.cookies.set(name, value);
        antwort = NextResponse.next({ request });
        for (const { name, value, options } of liste) antwort.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const pfad = request.nextUrl.pathname;
  const ziel = umleitung(pfad, Boolean(data.user));
  if (!ziel) return antwort;
  if (pfad.startsWith('/api/')) return NextResponse.json({ fehler: 'nicht_angemeldet' }, { status: 401 });
  const url = request.nextUrl.clone();
  url.pathname = ziel;
  url.search = '';
  const um = NextResponse.redirect(url);
  for (const c of antwort.cookies.getAll()) um.cookies.set(c);
  return um;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|.*\\.(?:svg|png|jpg|webp|ico)$).*)'],
};
