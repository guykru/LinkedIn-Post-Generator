'use client';
import { useState } from 'react';

/**
 * Aufklappbarer Abschnitt einer Seite. Zugeklappt zeigt er Titel und einen kurzen Stand.
 * offen gilt nur am Anfang: Nach dem Speichern bleibt der Abschnitt so, wie die Person ihn gelassen hat.
 */
export function Abschnitt({ titel, stand, offen, children }: { titel: string; stand?: string; offen?: boolean; children: React.ReactNode }) {
  const [auf, setAuf] = useState(!!offen);
  return (
    <details className="card abschnitt" open={auf} onToggle={(e) => setAuf(e.currentTarget.open)}>
      <summary><h2>{titel}</h2>{stand && <span className="dim">{stand}</span>}</summary>
      <div className="inhalt">{children}</div>
    </details>
  );
}
