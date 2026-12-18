'use client';
import { useState } from 'react';
import { supabaseImBrowser } from '@/lib/supabase/browser';

export function Anmeldeformular() {
  const [email, setEmail] = useState('');
  const [stand, setStand] = useState<'bereit' | 'sendet' | 'gesendet' | 'fehler'>('bereit');

  async function senden(e: React.FormEvent) {
    e.preventDefault();
    setStand('sendet');
    const { error } = await supabaseImBrowser().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/auth/bestaetigen` },
    });
    setStand(error ? 'fehler' : 'gesendet');
  }

  if (stand === 'gesendet') {
    return <p className="ok" role="status">Der Link ist unterwegs an {email.trim()}. Öffne ihn auf diesem Gerät.</p>;
  }
  return (
    <form onSubmit={senden} className="field">
      <label htmlFor="email">E-Mail-Adresse</label>
      <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {stand === 'fehler' && <p className="fehler" role="alert">Der Link konnte nicht verschickt werden. Prüfe die Adresse und versuche es in einer Minute noch einmal. Neu dabei? Dann braucht es zuerst eine Einladung vom Verwalter deiner Firma.</p>}
      <button className="btn primary" disabled={stand === 'sendet'}>{stand === 'sendet' ? 'Link wird verschickt' : 'Link schicken'}</button>
    </form>
  );
}
