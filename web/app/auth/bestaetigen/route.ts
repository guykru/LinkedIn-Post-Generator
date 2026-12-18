import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { supabaseAufServer } from '@/lib/supabase/server';
import { sichererRuecksprung } from '@/lib/auth/wegweiser';

// Rückkehr vom E-Mail-Link: Sitzung anlegen, offene Einladung einlösen, weiter zur App.
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  const supabase = await supabaseAufServer();
  const code = p.get('code');
  const tokenHash = p.get('token_hash');
  const typ = p.get('type') as EmailOtpType | null;
  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && typ) ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type: typ })).error;
  const url = request.nextUrl.clone();
  url.search = '';
  if (!ok) {
    url.pathname = '/anmelden';
    url.searchParams.set('fehler', 'link');
    return NextResponse.redirect(url);
  }
  await supabase.rpc('einladung_einloesen');
  url.pathname = sichererRuecksprung(p.get('next'));
  return NextResponse.redirect(url);
}
