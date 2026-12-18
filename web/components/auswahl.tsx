'use client';

export function Chips<T extends string>({ titel, optionen, wert, waehle, gesperrt }: { titel: string; optionen: readonly T[]; wert: T; waehle: (o: T) => void; gesperrt?: boolean }) {
  return (
    <div className="field" role="group" aria-label={titel}>
      <div className="legend">{titel}</div>
      <div className="chips">
        {optionen.map((o) => (
          <button key={o} type="button" className="chip" aria-pressed={o === wert} disabled={gesperrt} onClick={() => waehle(o)}>{o}</button>
        ))}
      </div>
    </div>
  );
}

export function Schritte({ schritt }: { schritt: 1 | 2 | 3 }) {
  return (
    <ol className="steps" aria-label="Schritte">
      {['Stichworte', 'Rückfragen', 'Varianten'].map((l, i) => (
        <li key={l} className={`${i < schritt ? 'done ' : ''}${i < schritt - 1 ? 'passed' : ''}`} aria-current={i === schritt - 1 ? 'step' : undefined}>{l}</li>
      ))}
    </ol>
  );
}
