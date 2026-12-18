'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BILDZEILE_MAX, bildzeileOderErsterSatz, ohneEszett, safeUrl, type Variante } from '@/lib/post-logic';
import { zeichneBild } from '@/lib/bild/zeichnen';
import { rufStrom, type ApiFehler } from '@/lib/api';
import { bildzeileSpeichern } from '@/app/(app)/aktionen';
import { Status } from './status';

export interface EntwurfAnsicht { id: string; varianten: Variante[]; pruefen: string[]; quelle: { titel: string; url: string | null } | null }

const WUENSCHE = ['Kürzer', 'Lockerer', 'Fachlicher', 'Mit Frage am Ende'];

export function Ergebnis({ entwurf, kopf, neuBeginnen }: { entwurf: EntwurfAnsicht; kopf?: React.ReactNode; neuBeginnen?: () => void }) {
  const router = useRouter();
  const [varianten, setVarianten] = useState<Variante[]>(() => entwurf.varianten.map((v) => ({ ...v, bildzeile: typeof v.bildzeile === 'string' ? v.bildzeile : bildzeileOderErsterSatz({ ...v }) })));
  const [nr, setNr] = useState(0);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [strom, setStrom] = useState<string | null>(null);
  const [bildUrl, setBildUrl] = useState<string>('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const post = useRef<HTMLParagraphElement>(null);
  const v = varianten[nr] ?? varianten[0];
  const quelleUrl = safeUrl(entwurf.quelle?.url);

  useEffect(() => {
    let aktuell = true;
    const c = canvas.current;
    if (!c) return;
    zeichneBild(c, v.bildzeile || '').then(() => { if (aktuell) { try { setBildUrl(c.toDataURL('image/png')); } catch { setBildUrl(''); } } });
    return () => { aktuell = false; };
  }, [v.bildzeile]);

  async function kopieren() {
    setFehler(null);
    try {
      await navigator.clipboard.writeText(v.text);
      setHinweis('Kopiert. Jetzt in LinkedIn einfügen.');
    } catch {
      if (post.current) {
        const bereich = document.createRange();
        bereich.selectNodeContents(post.current);
        const auswahl = getSelection();
        auswahl?.removeAllRanges();
        auswahl?.addRange(bereich);
      }
      setHinweis('Der Text ist markiert. Drück Strg+C (Mac: Cmd+C), um ihn zu kopieren.');
    }
  }

  async function ueberarbeiten(wunsch: string) {
    if (laeuft) return;
    setLaeuft(`Claude überarbeitet den Post: ${wunsch}`); setFehler(null); setHinweis(null);
    const r = await rufStrom('/api/ai/ueberarbeiten', { entwurfId: entwurf.id, variante: nr, wunsch }, setStrom);
    setStrom(null); setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    if (!r.daten) { setFehler({ fehler: 'antwort_unlesbar', meldung: 'Claude hat keinen Text geliefert. Versuche es noch einmal.' }); return; }
    setVarianten((alt) => alt.map((x, i) => (i === nr ? { ...x, text: r.daten } : x)));
  }

  function bildzeile(wert: string) {
    const sauber = ohneEszett(wert).slice(0, BILDZEILE_MAX);
    setVarianten((alt) => alt.map((x, i) => (i === nr ? { ...x, bildzeile: sauber } : x)));
  }

  return (
    <div className="col">
      {kopf}
      <div>
        <h1>Dein Post in drei Varianten</h1>
        <p className="lead">Jede Variante beginnt anders. Der erste Satz entscheidet, ob jemand weiterliest.</p>
      </div>
      <div className="chips" role="group" aria-label="Variante">
        {varianten.map((x, i) => (
          <button key={i} type="button" className="chip" aria-pressed={i === nr} disabled={!!laeuft} onClick={() => { setNr(i); setHinweis(null); }}>{x.titel}</button>
        ))}
      </div>
      <div className="result">
        <div className="left">
          <div className="preview">
            <div className="who">
              <div className="avatar" aria-hidden="true">in</div>
              <div><strong>Vorschau</strong><small>So erscheint der Text auf LinkedIn</small></div>
            </div>
            <p className="post" id="post" ref={post}>{strom ?? v.text}</p>
          </div>
          <div className="card">
            <h2>Bild zum Post</h2>
            <p className="small">Mit Logo und Farben von flexunite. Lade es herunter und häng es in LinkedIn an den Post an.</p>
            <canvas id="bild" ref={canvas} className="bild" width={1200} height={1200} role="img" aria-label="Bild zum Post mit flexunite-Logo und der Schlagzeile" />
            <div className="field">
              <label htmlFor="bildzeile">Schlagzeile auf dem Bild</label>
              <input type="text" id="bildzeile" value={v.bildzeile || ''} maxLength={BILDZEILE_MAX}
                onChange={(e) => bildzeile(e.target.value)} onBlur={() => { void bildzeileSpeichern(entwurf.id, nr, v.bildzeile || ''); }} />
            </div>
            {bildUrl
              ? <a className="btn outline small" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href={bildUrl} download="linkedin-post-bild.png">Bild herunterladen</a>
              : <p className="dim">Klick mit der rechten Maustaste auf das Bild und wähl «Bild speichern unter».</p>}
          </div>
        </div>
        <div className="tools">
          <button type="button" className="btn primary" disabled={!!laeuft} onClick={kopieren}>Text kopieren</button>
          <div className="pair">
            {WUENSCHE.map((w) => <button key={w} type="button" className="btn small" disabled={!!laeuft} onClick={() => ueberarbeiten(w)}>{w}</button>)}
          </div>
          <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
          <div className="card check">
            <h2>Bitte vor dem Posten prüfen</h2>
            {entwurf.pruefen.length
              ? <ul>{entwurf.pruefen.map((p, i) => <li key={i}>{p}</li>)}</ul>
              : <p className="small">Claude hat nichts Auffälliges gefunden. Lies trotzdem einmal gegen.</p>}
            {quelleUrl && <p className="small">Quelle: <a href={quelleUrl} target="_blank" rel="noopener noreferrer">{entwurf.quelle?.titel || quelleUrl}</a></p>}
          </div>
          <p className="dim">Das Tool soll keine Zahlen, Kunden oder Zitate erfinden. Verlass dich trotzdem nicht blind darauf.</p>
          <button type="button" className="btn" disabled={!!laeuft} onClick={() => (neuBeginnen ? neuBeginnen() : router.push('/'))}>Neuen Post beginnen</button>
        </div>
      </div>
    </div>
  );
}
