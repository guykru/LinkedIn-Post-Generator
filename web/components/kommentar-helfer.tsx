'use client';
import { useState } from 'react';
import { MAX_INPUT } from '@/lib/post-logic';
import { ruf, type ApiFehler } from '@/lib/api';
import type { EntwurfKurz } from '@/lib/entwurf-kurz';
import { Status } from './status';

type Vorschlaege = { antworten: { art: string; text: string }[]; nachricht: string };

export function KommentarHelfer({ entwuerfe, start }: { entwuerfe: EntwurfKurz[]; start: string }) {
  const [kommentar, setKommentar] = useState('');
  const [postId, setPostId] = useState(entwuerfe.some((d) => d.id === start) ? start : '');
  const [postText, setPostText] = useState('');
  const [ergebnis, setErgebnis] = useState<Vorschlaege | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);

  async function vorschlagen() {
    if (!kommentar.trim()) { setFehler('Füg zuerst den Kommentar ein.'); return; }
    const d = entwuerfe.find((x) => x.id === postId);
    const post = d ? (d.varianten[d.ergebnis?.variante ?? 0] ?? d.varianten[0])?.text ?? '' : postText;
    setLaeuft('Claude überlegt sich drei Antworten'); setFehler(null); setHinweis(null);
    const r = await ruf<Vorschlaege>('/api/ai/antworten', { kommentar, post, angebot: d?.angebot ?? '' });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setErgebnis(r.daten);
  }
  async function kopiere(text: string, meldung: string) {
    try { await navigator.clipboard.writeText(text); setHinweis(meldung); setFehler(null); }
    catch { setFehler('Kopieren ging hier nicht. Markiere den Text und kopiere ihn von Hand.'); }
  }

  return (
    <div className="col">
      <div>
        <h1>Kommentar-Helfer</h1>
        <p className="lead">Kopier einen Kommentar unter deinem Post hier hinein. Du bekommst drei Antworten zur Auswahl. Die App liest und schreibt nichts auf LinkedIn.</p>
      </div>
      <div className="panel">
        <div className="field">
          <label htmlFor="k-kommentar">Der Kommentar</label>
          <textarea id="k-kommentar" rows={3} maxLength={MAX_INPUT} value={kommentar} placeholder="z. B. Spannend! Wie habt ihr den Rückweg getestet?" onChange={(e) => setKommentar(e.target.value)} />
        </div>
        <div className="field" style={{ minWidth: 220, maxWidth: 420 }}>
          <label htmlFor="k-post">Zu welchem Post?</label>
          <select id="k-post" value={postId} onChange={(e) => setPostId(e.target.value)}>
            <option value="">Anderer Post, Text unten einfügen</option>
            {entwuerfe.map((d) => <option key={d.id} value={d.id}>{(d.titel || 'Ohne Titel').slice(0, 70)}</option>)}
          </select>
        </div>
        {!postId && (
          <div className="field">
            <label htmlFor="k-post-text">Text deines Posts (freiwillig, macht die Antworten treffender)</label>
            <textarea id="k-post-text" rows={3} maxLength={MAX_INPUT} value={postText} onChange={(e) => setPostText(e.target.value)} />
          </div>
        )}
      </div>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
      <div className="row"><button type="button" className="btn primary" disabled={!!laeuft} onClick={vorschlagen}>{ergebnis ? 'Neue Antworten vorschlagen' : 'Antworten vorschlagen'}</button></div>
      {ergebnis && (
        <div className="grid">
          {ergebnis.antworten.map((a, i) => (
            <div className="card" key={i}>
              <div className="rubrik">{a.art}</div>
              <p className="post">{a.text}</p>
              <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={() => kopiere(a.text, 'Antwort kopiert. Füg sie in LinkedIn unter dem Kommentar ein.')}>Kopieren</button>
            </div>
          ))}
        </div>
      )}
      {ergebnis?.nachricht && (
        <div className="card hook">
          <h2>Direktnachricht dazu</h2>
          <p className="small">Der Kommentar enthält euer Stichwort. Schick der Person danach diese Nachricht und häng das Angebot an.</p>
          <p className="post">{ergebnis.nachricht}</p>
          <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} onClick={() => kopiere(ergebnis.nachricht, 'Nachricht kopiert.')}>Kopieren</button>
        </div>
      )}
    </div>
  );
}
