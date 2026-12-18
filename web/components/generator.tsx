'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BRANCHEN, LAENGEN, MAX_INPUT, TOENE, type Einstellungen, type Laenge, type Ton, type Variante } from '@/lib/post-logic';
import { ruf, type ApiFehler } from '@/lib/api';
import { Chips, Schritte } from './auswahl';
import { Status } from './status';
import { Ergebnis, type EntwurfAnsicht } from './ergebnis';

export function Generator({ vorgaben }: { vorgaben: Einstellungen }) {
  const router = useRouter();
  const [schritt, setSchritt] = useState<1 | 2 | 3>(1);
  const [stichworte, setStichworte] = useState('');
  const [ton, setTon] = useState<Ton>(vorgaben.ton);
  const [laenge, setLaenge] = useState<Laenge>(vorgaben.laenge);
  const [branche, setBranche] = useState(BRANCHEN[0]);
  const [fragen, setFragen] = useState<string[]>([]);
  const [antworten, setAntworten] = useState<string[]>(['', '', '']);
  const [entwurf, setEntwurf] = useState<EntwurfAnsicht | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | string | null>(null);

  async function rueckfragen() {
    if (!stichworte.trim()) { setFehler('Schreib zuerst ein paar Stichworte, zum Beispiel «Citrix-Migration am Wochenende».'); return; }
    setLaeuft('Claude überlegt sich drei Rückfragen'); setFehler(null);
    const r = await ruf<{ fragen: string[] }>('/api/ai/fragen', { stichworte, ton, branche });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setFragen(r.daten.fragen); setAntworten(['', '', '']); setSchritt(2);
  }

  async function schreiben() {
    setLaeuft('Claude schreibt drei Varianten'); setFehler(null);
    const r = await ruf<{ id: string; varianten: Variante[]; pruefen: string[] }>('/api/ai/post', {
      stichworte, ton, laenge, branche, antworten: fragen.map((frage, i) => ({ frage, antwort: antworten[i] ?? '' })),
    });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setEntwurf({ ...r.daten, quelle: null }); setSchritt(3);
    router.refresh();
  }

  function neu() {
    setEntwurf(null); setStichworte(''); setFragen([]); setSchritt(1); setFehler(null);
  }

  if (schritt === 3 && entwurf) return <Ergebnis entwurf={entwurf} kopf={<Schritte schritt={3} />} neuBeginnen={neu} vorgaben={vorgaben} />;

  if (schritt === 2 && fragen.length === 3) {
    return (
      <div className="col">
        <Schritte schritt={2} />
        <div>
          <h1>Drei kurze Rückfragen</h1>
          <p className="lead">Antworte so, wie du es einem Kollegen am Kaffeeautomaten erzählen würdest. Du kannst Fragen auch leer lassen.</p>
        </div>
        {fragen.map((frage, i) => (
          <div className="card" key={i}>
            <div className="field">
              <label htmlFor={`a${i}`}>{i + 1}. {frage}</label>
              <textarea id={`a${i}`} rows={2} maxLength={MAX_INPUT} value={antworten[i] ?? ''} onChange={(e) => setAntworten((alt) => alt.map((a, j) => (j === i ? e.target.value : a)))} />
            </div>
          </div>
        ))}
        <Status laeuft={laeuft} fehler={fehler} />
        <div className="row">
          <button type="button" className="btn primary" disabled={!!laeuft} onClick={schreiben}>Drei Varianten schreiben</button>
          <button type="button" className="btn" disabled={!!laeuft} onClick={() => { setSchritt(1); setFehler(null); }}>Zurück</button>
        </div>
      </div>
    );
  }

  return (
    <div className="col">
      <Schritte schritt={1} />
      <div>
        <h1>Worüber willst du posten?</h1>
        <p className="lead">Zwei, drei Stichworte reichen. Den Rest fragt dich das Tool.</p>
      </div>
      <div className="panel">
      <div className="field">
        <label htmlFor="stich">Deine Stichworte</label>
        <textarea id="stich" rows={3} maxLength={MAX_INPUT} value={stichworte} placeholder="z. B. Citrix-Migration am Wochenende, Montag lief alles" onChange={(e) => setStichworte(e.target.value)} />
      </div>
      <div className="trenner" />
      <div className="split">
        <Chips titel="Ton" optionen={TOENE} wert={ton} waehle={setTon} />
        <Chips titel="Länge" optionen={LAENGEN} wert={laenge} waehle={setLaenge} />
      </div>
      <div className="field" style={{ maxWidth: 320 }}>
        <label htmlFor="branche">Branche</label>
        <select id="branche" value={branche} onChange={(e) => setBranche(e.target.value)}>
          {BRANCHEN.map((b) => <option key={b}>{b}</option>)}
          {['Handwerk', 'Beratung', 'Industrie'].map((b) => <option key={b} disabled>{b} (kommt später)</option>)}
        </select>
      </div>
      </div>
      <Status laeuft={laeuft} fehler={fehler} />
      <div className="row">
        <button type="button" className="btn primary" disabled={!!laeuft} onClick={rueckfragen}>Weiter zu den Rückfragen</button>
        <Link className="btn" href="/themen">Keine Idee? Aktuelle Themen ansehen</Link>
      </div>
    </div>
  );
}
