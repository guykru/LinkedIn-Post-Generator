'use client';
import { useActionState } from 'react';
import { profilSpeichern, type Meldung } from '@/app/(app)/aktionen';
import { MAX_INPUT } from '@/lib/post-logic';

interface Props { profil: { was: string; wen: string; tabu: string }; stil: string; verwalter: boolean }

export function ProfilFormular({ profil, stil, verwalter }: Props) {
  const [stand, aktion, laeuft] = useActionState<Meldung, FormData>(profilSpeichern, { fehler: null });
  const feld = (name: string, titel: string, wert: string, platzhalter: string, nurLesen: boolean) => (
    <div className="field">
      <label htmlFor={`p-${name}`}>{titel}</label>
      <textarea id={`p-${name}`} name={name} rows={3} maxLength={MAX_INPUT} defaultValue={wert} placeholder={platzhalter} readOnly={nurLesen} />
    </div>
  );
  return (
    <form action={aktion} className="col">
      <div className="grid">
        {feld('was', 'Was macht ihr?', profil.was, 'z. B. IT-Infrastruktur und digitale Arbeitsplätze', !verwalter)}
        {feld('wen', 'Für wen?', profil.wen, 'z. B. mittelständische Firmen ohne grosse IT-Abteilung', !verwalter)}
        {feld('tabu', 'Wörter und Themen, die tabu sind', profil.tabu, 'z. B. «disruptiv», Kundennamen ohne Freigabe', !verwalter)}
        {feld('stil', 'Dein Stil: zwei, drei eigene Texte einfügen', stil, 'Mails, alte Posts oder Blogtexte von dir', false)}
      </div>
      <p className="dim">
        {verwalter ? 'Die ersten drei Felder gelten für alle in eurer Firma.' : 'Die ersten drei Felder pflegt euer Verwalter, du kannst sie lesen.'} Deine Stilvorlage siehst nur du.
      </p>
      {stand.fehler && <p className="fehler" role="alert">{stand.fehler}</p>}
      {stand.ok && <p className="ok" role="status">{stand.ok}</p>}
      <div className="row"><button className="btn primary" disabled={laeuft}>Profil speichern</button></div>
    </form>
  );
}
