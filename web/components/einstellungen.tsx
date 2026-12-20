'use client';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ruf, type ApiFehler } from '@/lib/api';
import { einladen, firmaVerlassen, kontoLoeschen, type Meldung } from '@/app/(app)/aktionen';
import { Status } from './status';

export function Schluessel({ endung }: { endung: string | null }) {
  const router = useRouter();
  const [wert, setWert] = useState('');
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setLaeuft('Der Schlüssel wird bei Anthropic geprüft'); setFehler(null);
    const r = await ruf<{ endung: string }>('/api/schluessel', { schluessel: wert }, 'PUT');
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setWert('');
    router.refresh();
  }
  async function entfernen() {
    setLaeuft('Der Schlüssel wird entfernt'); setFehler(null);
    const r = await ruf('/api/schluessel', undefined, 'DELETE');
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    router.refresh();
  }

  return (
    <>
      <p className="small">Ein Schlüssel für alle. Die Kosten für die KI laufen über euer Konto bei Anthropic, nicht über diese App.</p>
      <ol className="small">
        <li>Konto bei Anthropic anlegen: <a href="https://platform.claude.com" target="_blank" rel="noopener noreferrer">Anthropic Console</a></li>
        <li>Zahlungsart und Ausgabengrenze hinterlegen</li>
        <li>Schlüssel erzeugen und hier einfügen</li>
      </ol>
      {endung
        ? <p className="ok" role="status">Schlüssel endet auf ••••{endung}</p>
        : <p className="notice">Es ist noch kein Schlüssel hinterlegt. Ohne ihn kann niemand Posts erzeugen.</p>}
      <form onSubmit={speichern} className="field">
        <label htmlFor="schluessel">KI-Schlüssel von Anthropic</label>
        <input id="schluessel" type="password" autoComplete="off" spellCheck={false} value={wert} placeholder="sk-ant-…" onChange={(e) => setWert(e.target.value)} required />
        <p className="dim">Er wird verschlüsselt gespeichert und nie wieder angezeigt.</p>
        <div className="row">
          <button className="btn primary small" disabled={!!laeuft}>Schlüssel prüfen und speichern</button>
          {endung && <button type="button" className="btn small" disabled={!!laeuft} onClick={entfernen}>Schlüssel entfernen</button>}
        </div>
      </form>
      <Status laeuft={laeuft} fehler={fehler} />
    </>
  );
}

export function Limit({ limit }: { limit: number }) {
  const router = useRouter();
  const [wert, setWert] = useState(String(limit));
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setLaeuft('Das Limit wird gespeichert'); setFehler(null); setHinweis(null);
    const r = await ruf('/api/limit', { limitProPerson: Number(wert) }, 'PUT');
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setHinweis('Limit gespeichert.');
    router.refresh();
  }

  return (
    <div className="field">
      <h2>Monatslimit für Posts</h2>
      <p className="small">So viele Posts darf jede Person pro Monat erzeugen.</p>
      <form onSubmit={speichern} className="field">
        <label htmlFor="limit">Posts pro Person und Monat</label>
        <input id="limit" type="number" min={1} max={1000} step={1} required value={wert} onChange={(e) => setWert(e.target.value)} style={{ maxWidth: 160 }} />
        <div className="row"><button className="btn small" disabled={!!laeuft}>Limit speichern</button></div>
      </form>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
    </div>
  );
}

/** Monatsbudget der Firma für die KI in USD und Tageslimit der Hilfsaufrufe pro Person. */
export function Kostenrahmen({ budgetUsd, hilfenProTag }: { budgetUsd: number; hilfenProTag: number }) {
  const router = useRouter();
  const [budget, setBudget] = useState(String(budgetUsd));
  const [hilfen, setHilfen] = useState(String(hilfenProTag));
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);

  async function speichern(e: React.FormEvent) {
    e.preventDefault();
    setLaeuft('Budget und Tageslimit werden gespeichert'); setFehler(null); setHinweis(null);
    const r = await ruf('/api/kostenrahmen', { budgetUsd: Number(budget), hilfenProTag: Number(hilfen) }, 'PUT');
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setHinweis('Budget und Tageslimit gespeichert.');
    router.refresh();
  }

  return (
    <form onSubmit={speichern} className="field">
      <h2>Monatsbudget und Hilfsaufrufe</h2>
      <p className="small">Ist das Budget erreicht, ruft niemand in eurer Firma die KI mehr auf, bis der neue Monat beginnt oder du es erhöhst. Eine Ausgabengrenze in der Anthropic Console schützt zusätzlich.</p>
      <label htmlFor="budget">Monatsbudget der Firma in USD</label>
      <input id="budget" type="number" min={1} max={100000} step={0.01} required value={budget} onChange={(x) => setBudget(x.target.value)} style={{ maxWidth: 160 }} />
      <label htmlFor="hilfen">Hilfsaufrufe pro Person und Tag</label>
      <input id="hilfen" type="number" min={1} max={1000} step={1} required value={hilfen} onChange={(x) => setHilfen(x.target.value)} style={{ maxWidth: 160 }} />
      <p className="dim">Hilfsaufrufe sind Rückfragen, Themensuche, Hook-Check, Karussell, Kommentar-Antworten und Überarbeiten. Sie zählen nicht als Post, aber gegen dieses Tageslimit und das Budget.</p>
      <div className="row"><button className="btn small" disabled={!!laeuft}>Budget und Hilfsaufrufe speichern</button></div>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
    </form>
  );
}

export function Einladen() {
  const [stand, aktion, laeuft] = useActionState<Meldung, FormData>(einladen, { fehler: null });
  return (
    <form action={aktion} className="field">
      <label htmlFor="einladung">E-Mail-Adresse der Person</label>
      <input id="einladung" name="email" type="email" required maxLength={254} autoComplete="off" />
      <label htmlFor="rolle">Rolle</label>
      <select id="rolle" name="rolle" defaultValue="mitglied" style={{ maxWidth: 260 }}>
        <option value="mitglied">Mitglied</option>
        <option value="verwalter">Verwalter</option>
      </select>
      {stand.fehler && <p className="fehler" role="alert">{stand.fehler}</p>}
      {stand.ok && <p className="ok" role="status">{stand.ok}</p>}
      <div className="row"><button className="btn small" disabled={laeuft}>Einladen</button></div>
    </form>
  );
}

export function Verlassen() {
  const [stand, aktion, laeuft] = useActionState<Meldung, FormData>(firmaVerlassen, { fehler: null });
  const [sicher, setSicher] = useState(false);
  return (
    <>
      <p className="small">Du gehörst danach zu keiner Firma mehr und kannst eine eigene anlegen oder eine andere Einladung annehmen. Deine Entwürfe in dieser Firma werden gelöscht.</p>
      {stand.fehler && <p className="fehler" role="alert">{stand.fehler}</p>}
      {sicher ? (
        <form action={aktion} className="row">
          <button className="btn small" disabled={laeuft}>Ja, Firma verlassen</button>
          <button type="button" className="btn small" onClick={() => setSicher(false)}>Abbrechen</button>
        </form>
      ) : (
        <div className="row"><button type="button" className="btn small" onClick={() => setSicher(true)}>Firma verlassen</button></div>
      )}
    </>
  );
}

/** Eigene Daten herunterladen und das Konto löschen */
export function MeineDaten({ allein }: { allein: boolean }) {
  const [stand, aktion, laeuft] = useActionState<Meldung, FormData>(kontoLoeschen, { fehler: null });
  const [sicher, setSicher] = useState(false);
  return (
    <>
      <p className="small">Lade alle deine Entwürfe und Angaben als Datei herunter, zum Aufbewahren oder Mitnehmen.</p>
      <div className="row"><a className="btn small" href="/api/meine-daten" download>Meine Daten herunterladen</a></div>
      <p className="small">Konto löschen entfernt dein Konto, deine Entwürfe und deinen Verbrauch endgültig.{allein ? ' Du bist allein in eurer Firma, darum wird auch die Firma mit Schlüssel und Einstellungen gelöscht.' : ' Die geschätzten Kosten bleiben eurer Firma erhalten.'}</p>
      {stand.fehler && <p className="fehler" role="alert">{stand.fehler}</p>}
      {sicher ? (
        <form action={aktion} className="col" style={{ gap: 8 }}>
          <div className="field">
            <label htmlFor="bestaetigung">Zur Bestätigung LÖSCHEN eintippen</label>
            <input id="bestaetigung" name="bestaetigung" autoComplete="off" />
          </div>
          <div className="row">
            <button className="btn small" disabled={laeuft}>Konto endgültig löschen</button>
            <button type="button" className="btn small" onClick={() => setSicher(false)}>Abbrechen</button>
          </div>
        </form>
      ) : (
        <div className="row"><button type="button" className="btn small" onClick={() => setSicher(true)}>Konto löschen</button></div>
      )}
    </>
  );
}
