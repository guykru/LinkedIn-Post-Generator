import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { umleitung } from '@/lib/auth/wegweiser';

/**
 * Content-Security-Policy mit einer Nonce pro Anfrage: Nur Skripte der App laufen, eingeschleuster Code nicht.
 * Stile bleiben inline erlaubt, weil React Stilattribute setzt. Verbindungen nur zur App und zu Supabase.
 */
export function sicherheitsregeln(nonce: string, supabaseUrl: string, entwicklung: boolean): string {
  let supabase = '';
  try { supabase = new URL(supabaseUrl).origin; } catch { /* ohne Supabase-Adresse nur die App selbst */ }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${entwicklung ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "font-src 'self'",
    `connect-src 'self'${supabase ? ' ' + supabase : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

// Erneuert die Sitzung, setzt die Sicherheitsregeln und leitet Unangemeldete zur Anmeldung.
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = sicherheitsregeln(nonce, process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NODE_ENV === 'development');
  // Next liest die Nonce aus der Anfrage und setzt sie in seine eigenen Skript-Tags
  const kopf = new Headers(request.headers);
  kopf.set('x-nonce', nonce);
  kopf.set('Content-Security-Policy', csp);
  const weiter = () => NextResponse.next({ request: { headers: kopf } });
  let antwort = weiter();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (liste) => {
        for (const { name, value } of liste) request.cookies.set(name, value);
        antwort = weiter();
        for (const { name, value, options } of liste) antwort.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const pfad = request.nextUrl.pathname;
  const ziel = umleitung(pfad, Boolean(data.user));
  antwort.headers.set('Content-Security-Policy', csp);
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
