'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Ergebnis, Variante } from '@/lib/post-logic';
import { ergebnisSpeichern } from '@/app/(app)/aktionen';

/** «Wie lief er?»: Reaktionen, Kommentare und Aufrufe eines geposteten Entwurfs. */
export function ErgebnisEintragen({ id, varianten, ergebnis, link = null }: { id: string; varianten: Variante[]; ergebnis: Ergebnis | null; link?: string | null }) {
  const router = useRouter();
  const [offen, setOffen] = useState(false);
  const [w, setW] = useState({ variante: ergebnis?.variante ?? 0, reaktionen: ergebnis?.reaktionen ?? '', kommentare: ergebnis?.kommentare ?? '', aufrufe: ergebnis?.aufrufe ?? '', link: link ?? '' });
  const [meldung, setMeldung] = useState<string | null>(null);
  if (!offen) {
    return (
      <>
        {ergebnis && <p className="small"><strong>{[ergebnis.reaktionen ? `${ergebnis.reaktionen} Reaktionen` : null, ergebnis.kommentare ? `${ergebnis.kommentare} Kommentare` : null,
          ergebnis.interaktionen ? `${ergebnis.interaktionen} Interaktionen` : null, ergebnis.aufrufe ? `${ergebnis.aufrufe} Aufrufe` : null].filter(Boolean).join(', ') || 'noch keine Zahlen'}</strong></p>}
        {meldung && <p className="small">{meldung}</p>}
        <button type="button" className="btn small" onClick={() => { setOffen(true); setMeldung(null); }}>{ergebnis ? 'Ergebnis ändern' : 'Wie lief er?'}</button>
      </>
    );
  }
  const feld = (k: 'reaktionen' | 'kommentare' | 'aufrufe', label: string) => (
    <div className="field">
      <label htmlFor={`${k}-${id}`}>{label}</label>
      <input type="number" id={`${k}-${id}`} min={0} placeholder="0" value={w[k]} onChange={(e) => setW({ ...w, [k]: e.target.value })} />
    </div>
  );
  async function speichern() {
    const r = await ergebnisSpeichern(id, { ...w, interaktionen: ergebnis?.interaktionen ?? 0 });
    setMeldung(r.fehler ?? r.ok ?? null);
    if (!r.fehler) { setOffen(false); router.refresh(); }
  }
  return (
    <div className="ergebnis">
      <div className="field">
        <label htmlFor={`v-${id}`}>Gepostete Variante</label>
        <select id={`v-${id}`} value={w.variante} onChange={(e) => setW({ ...w, variante: Number(e.target.value) })}>
          {varianten.map((x, i) => <option key={i} value={i}>{x.titel || `Variante ${i + 1}`}</option>)}
        </select>
      </div>
      <div className="drei">{feld('reaktionen', 'Reaktionen')}{feld('kommentare', 'Kommentare')}{feld('aufrufe', 'Aufrufe')}</div>
      <div className="field">
        <label htmlFor={`l-${id}`}>Link zum Post (für das Einlesen der Zahlen)</label>
        <input type="url" id={`l-${id}`} placeholder="https://www.linkedin.com/feed/update/…" value={w.link} onChange={(e) => setW({ ...w, link: e.target.value })} />
      </div>
      {meldung && <p className="notice">{meldung}</p>}
      <div className="row">
        <button type="button" className="btn primary small" onClick={speichern}>Ergebnis speichern</button>
        <button type="button" className="btn small" onClick={() => setOffen(false)}>Abbrechen</button>
      </div>
    </div>
  );
}
