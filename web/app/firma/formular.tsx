'use client';
import { useActionState } from 'react';
import { firmaAnlegen } from './aktionen';

export function FirmaAnlegen() {
  const [stand, aktion, laeuft] = useActionState(firmaAnlegen, { fehler: null });
  return (
    <form action={aktion} className="field">
      <label htmlFor="name">Name der Firma</label>
      <input id="name" name="name" type="text" required maxLength={120} autoComplete="organization" />
      {stand.fehler && <p className="fehler" role="alert">{stand.fehler}</p>}
      <button className="btn primary" disabled={laeuft}>Firma anlegen</button>
    </form>
  );
}
