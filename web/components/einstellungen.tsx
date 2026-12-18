'use client';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ruf, type ApiFehler } from '@/lib/api';
import { einladen, firmaVerlassen, type Meldung } from '@/app/(app)/aktionen';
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
    <div className="card">
      <h2>KI-Schlüssel der Firma</h2>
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
    </div>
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
    <div className="card">
      <h2>Monatslimit</h2>
      <p className="small">So viele Posts darf jede Person pro Monat erzeugen. Rückfragen, Überarbeitungen und die Themensuche zählen nicht.</p>
      <form onSubmit={speichern} className="field">
        <label htmlFor="limit">Posts pro Person und Monat</label>
        <input id="limit" type="number" min={1} max={1000} step={1} required value={wert} onChange={(e) => setWert(e.target.value)} style={{ maxWidth: 160 }} />
        <div className="row"><button className="btn small" disabled={!!laeuft}>Limit speichern</button></div>
      </form>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
    </div>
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
    <div className="card">
      <h2>Firma verlassen</h2>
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
    </div>
  );
}
