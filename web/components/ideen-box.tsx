'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { IDEE_MAX } from '@/lib/post-logic';
import { ideeAnlegen } from '@/app/(app)/aktionen';
import { Diktat, DiktatHinweis } from './diktat';
import { Status } from './status';

export function IdeeFesthalten() {
  const router = useRouter();
  const [text, setText] = useState('');
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  async function festhalten() {
    setLaeuft('Die Idee wird gespeichert'); setFehler(null); setHinweis(null);
    const r = await ideeAnlegen(text);
    setLaeuft(null);
    if (r.fehler) { setFehler(r.fehler); return; }
    setText(''); setHinweis(r.ok ?? null); router.refresh();
  }
  return (
    <div className="panel">
      <div className="field">
        <label htmlFor="idee">Neue Idee</label>
        <textarea id="idee" rows={3} maxLength={IDEE_MAX} value={text} placeholder="z. B. Kunde hatte heute wieder das MFA-Problem nach dem Handywechsel"
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void festhalten(); }} />
      </div>
      <div className="row">
        <button type="button" className="btn primary" disabled={!!laeuft} onClick={festhalten}>Festhalten</button>
        <Diktat wert={text} setze={(t) => setText(t.slice(0, IDEE_MAX))} meldung={setHinweis} />
      </div>
      <DiktatHinweis />
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
    </div>
  );
}
