'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BILDZEILE_MAX, baueBilderPdf, bessereVorschlaege, bildzeileOderErsterSatz, findeKiMuster, findeVerbotene, findeVertrauliches, firmenAngaben, vertraulichHinweis,
  hookVon, kontaktStichwort, linkedinUrl, ohneEszett, safeUrl, type Einstellungen, type Folie, type Hook, type Variante,
  LINKEDIN_MAX, postLaenge, SAEULEN, boostNachricht, linkedinPostId, saeuleVon, teamsTeilenUrl,
} from '@/lib/post-logic';
import { FOLIE, zeichneBild, zeichneFolie, type Serie } from '@/lib/bild/zeichnen';
import { ruf, rufStrom, type ApiFehler } from '@/lib/api';
import { bildzeileSpeichern, folienSpeichern, hookUebernehmen, linkSpeichern, saeuleSpeichern } from '@/app/(app)/aktionen';
import { Status } from './status';

export interface EntwurfAnsicht {
  id: string; varianten: Variante[]; pruefen: string[]; quelle: { titel: string; url: string | null } | null;
  serie?: Serie; angebot?: string | null; ausNotiz?: boolean;
  saeule?: string | null; linkedinUrl?: string | null; boost?: string[] | null;
}

const WUENSCHE = ['Kürzer', 'Lockerer', 'Fachlicher', 'Natürlicher', 'Mit Frage am Ende'];

function HookKarte({ k, satz, laeuft, nimm }: { k: Hook; satz: string; laeuft: boolean; nimm: (s: string) => void }) {
  const vor = bessereVorschlaege(k);
  return (
    <div className="card hook">
      <div className="note">
        <div className="zahl" role="img" aria-label={`Note ${k.note} von 10`}>{k.note}<span> / 10</span></div>
        <div className="knoten" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <span key={i} className={i < k.note ? 'an' : undefined} />)}</div>
        <div><h2>Dein erster Satz</h2><p className="small">«{satz}»</p></div>
      </div>
      {k.urteil && <p>{k.urteil}</p>}
      {k.uebernommen && <p className="small">Das ist die Note, die Claude diesem Einstieg vorab gegeben hat. «Ersten Satz neu prüfen» bewertet ihn frisch.</p>}
      {!vor.length && !k.uebernommen && <p className="small">Claude hat keinen Einstieg gefunden, der klar besser wäre. Der Satz kann so bleiben.</p>}
      {vor.length > 0 && <p className="dim">{k.uebernommen ? 'Diese Vorschläge lägen noch höher.' : 'Stärkere Einstiege mit der Note, die der Post damit bekäme.'} Ein Klick ersetzt nur die erste Zeile, der Rest bleibt.</p>}
      {vor.length > 0 && (
        <ul className="vorschlaege">
          {vor.map((s) => {
            const mehr = s.note !== null && s.note > k.note;
            return (
              <li key={s.text}>
                {s.note !== null && (
                  <span className={'punkte' + (mehr ? ' mehr' : '')} role="img" aria-label={`Note ${s.note} von 10${mehr ? `, ${s.note - k.note} mehr als jetzt` : ''}`}>
                    <strong>{s.note}</strong><small>{mehr ? `+${s.note - k.note}` : s.note < k.note ? String(s.note - k.note) : '±0'}</small>
                  </span>
                )}
                <p>{s.text}</p>
                <button type="button" className="btn small" disabled={laeuft} onClick={() => nimm(s.text)}>Übernehmen</button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function BoostKarte({ entwurf, nr, laeuft, setLaeuft, setFehler, setHinweis }: {
  entwurf: EntwurfAnsicht; nr: number; laeuft: boolean; setLaeuft: (t: string | null) => void; setFehler: (f: ApiFehler | null) => void; setHinweis: (t: string | null) => void;
}) {
  const [link, setLink] = useState(entwurf.linkedinUrl ?? '');
  const [gespeichert, setGespeichert] = useState(entwurf.linkedinUrl ?? '');
  const [ideen, setIdeen] = useState<string[] | null>(entwurf.boost ?? null);
  const gueltig = !!linkedinPostId(gespeichert);
  async function linkWeg() {
    if (link.trim() === gespeichert) return;
    const r = await linkSpeichern(entwurf.id, link);
    if (r.fehler) { setFehler({ fehler: 'eingabe', meldung: r.fehler }); return; }
    setGespeichert(link.trim()); setFehler(null); setHinweis(r.ok ?? null);
  }
  async function sammeln() {
    setLaeuft('Claude sammelt Ideen für Kommentare'); setFehler(null); setHinweis(null);
    const r = await ruf<{ ideen: string[] }>('/api/ai/boost', { entwurfId: entwurf.id, variante: nr });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setIdeen(r.daten.ideen);
  }
  async function kopieren() {
    try { await navigator.clipboard.writeText(boostNachricht(gespeichert, ideen ?? [])); setHinweis('Nachricht kopiert. Füg sie im Teams-Chat ein.'); }
    catch { setFehler({ fehler: 'unbekannt', meldung: 'Kopieren ging hier nicht.' }); }
  }
  return (
    <div className="card">
      <h2>Kollegen-Boost</h2>
      <p className="small">Kommentare in der ersten Stunde bringen einem Post die meiste Reichweite. Nach dem Posten schickst du den Kollegen den Link mit Ideen zum Kommentieren.</p>
      <div className="field">
        <label htmlFor="boost-link">Link zum Post auf LinkedIn</label>
        <input type="url" id="boost-link" value={link} placeholder="https://www.linkedin.com/feed/update/…" onChange={(e) => setLink(e.target.value)} onBlur={linkWeg} />
      </div>
      {ideen && <ol className="boost">{ideen.map((t, i) => <li key={i}>{t}</li>)}</ol>}
      <div className="row">
        <button type="button" className="btn small" disabled={laeuft} onClick={sammeln}>{ideen ? 'Neue Ideen' : 'Ideen für Kommentare'}</button>
        {ideen && gueltig && <a className="btn primary small" href={teamsTeilenUrl(gespeichert, boostNachricht(gespeichert, ideen))} target="_blank" rel="noopener noreferrer">In Teams teilen</a>}
        {ideen && gueltig && <button type="button" className="btn small" onClick={kopieren}>Nachricht kopieren</button>}
      </div>
      {ideen && !gueltig && <p className="dim">Füg oben den Link zum Post ein, dann lässt sich die Nachricht in Teams teilen.</p>}
      {ideen && <p className="dim">Die Ideen sind Anstösse. Echte Kommentare in eigenen Worten wirken, kopierte fallen auf. Was in eckigen Klammern steht, füllt jeder mit seiner eigenen Erfahrung.</p>}
    </div>
  );
}

function FolienKarte({ folien, vorgaben, serie, aendern, laeuft, setHinweis, setFehler }: {
  folien: Folie[]; vorgaben: Einstellungen; serie: Serie; aendern: (f: Folie[], speichern: boolean) => void; laeuft: boolean;
  setHinweis: (t: string | null) => void; setFehler: (f: ApiFehler | null) => void;
}) {
  const leinwand = useRef<(HTMLCanvasElement | null)[]>([]);
  useEffect(() => {
    folien.forEach((f, i) => { const c = leinwand.current[i]; if (c) void zeichneFolie(c, f, i, folien.length, vorgaben, serie); });
  }, [folien, vorgaben, serie]);
  const feld = (i: number, k: keyof Folie, wert: string) => aendern(folien.map((f, j) => (j === i ? { ...f, [k]: ohneEszett(wert) } : f)), false);

  async function pdf() {
    try {
      const seiten = [];
      for (let i = 0; i < folien.length; i++) {
        const c = document.createElement('canvas');
        await zeichneFolie(c, folien[i], i, folien.length, vorgaben, serie);
        const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
        if (!blob) throw new Error('kein Bild');
        seiten.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), breite: FOLIE.w, hoehe: FOLIE.h });
      }
      const bytes = baueBilderPdf(seiten);
      const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
      const a = document.createElement('a'); a.href = url; a.download = 'linkedin-karussell.pdf'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setHinweis('PDF gespeichert. Wähl in LinkedIn beim Post «Dokument hinzufügen» und lade es hoch.');
    } catch {
      setFehler({ fehler: 'unbekannt', meldung: 'Das PDF liess sich hier nicht erstellen. Versuche es in einem anderen Browser.' });
    }
  }

  return (
    <div className="card">
      <h2>Karussell mit {folien.length} Folien</h2>
      <p className="small">Texte lassen sich hier noch anpassen. Das PDF lädst du in LinkedIn als Dokument zum Post hoch.</p>
      <div className="folien">
        {folien.map((f, i) => (
          <div className="folie" key={i}>
            <canvas ref={(c) => { leinwand.current[i] = c; }} width={FOLIE.w} height={FOLIE.h} role="img" aria-label={`Folie ${i + 1} von ${folien.length}: ${f.titel}`} />
            <input type="text" aria-label={`Titel der Folie ${i + 1}`} value={f.titel} maxLength={70} onChange={(e) => feld(i, 'titel', e.target.value)} onBlur={() => aendern(folien, true)} />
            <textarea aria-label={`Text der Folie ${i + 1}`} rows={3} value={f.text} maxLength={260} onChange={(e) => feld(i, 'text', e.target.value)} onBlur={() => aendern(folien, true)} />
          </div>
        ))}
      </div>
      <button type="button" className="btn primary small" style={{ alignSelf: 'flex-start' }} disabled={laeuft} onClick={pdf}>PDF herunterladen</button>
    </div>
  );
}

export function Ergebnis({ entwurf, kopf, neuBeginnen, vorgaben }: { entwurf: EntwurfAnsicht; kopf?: React.ReactNode; neuBeginnen?: () => void; vorgaben: Einstellungen }) {
  const router = useRouter();
  const [varianten, setVarianten] = useState<Variante[]>(() => entwurf.varianten.map((v) => ({ ...v, bildzeile: typeof v.bildzeile === 'string' ? v.bildzeile : bildzeileOderErsterSatz({ ...v }) })));
  const [nr, setNr] = useState(0);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [strom, setStrom] = useState<string | null>(null);
  const [bildUrl, setBildUrl] = useState<string>('');
  const [foto, setFoto] = useState<ImageBitmap | null>(null);
  const [saeule, setSaeule] = useState<string>(saeuleVon(entwurf));
  const canvas = useRef<HTMLCanvasElement>(null);
  const post = useRef<HTMLParagraphElement>(null);
  const v = varianten[nr] ?? varianten[0];
  const laenge = postLaenge(v.text);
  const quelleUrl = safeUrl(entwurf.quelle?.url);
  const muster = findeKiMuster(v.text);
  const gesperrt = findeVerbotene(v.text, vorgaben.verboten);
  // Bei jedem Post, nicht nur aus Notizen. Was die Firma selbst hinterlegt hat, gilt nicht als vertraulich.
  const vertraulich = vertraulichHinweis(findeVertrauliches(v.text, firmenAngaben(vorgaben)), !!entwurf.ausNotiz);
  const setzeVariante = (neu: Partial<Variante>) => setVarianten((alt) => alt.map((x, i) => (i === nr ? { ...x, ...neu } : x)));

  useEffect(() => {
    let aktuell = true;
    const c = canvas.current;
    if (!c) return;
    zeichneBild(c, v.bildzeile || '', vorgaben, entwurf.serie, foto).then(() => { if (aktuell) { try { setBildUrl(c.toDataURL('image/png')); } catch { setBildUrl(''); } } });
    return () => { aktuell = false; };
  }, [v.bildzeile, vorgaben, entwurf.serie, foto]);

  async function fotoWaehlen(datei: File | undefined) {
    if (!datei) return;
    if (!datei.type.startsWith('image/')) { setFehler({ fehler: 'eingabe', meldung: 'Das ist kein Bild. Nimm ein Foto im Format JPG oder PNG.' }); return; }
    try { setFoto(await createImageBitmap(datei)); setFehler(null); setHinweis('Foto gesetzt. Es bleibt nur bis zum Neuladen, das fertige Bild lädst du herunter.'); }
    catch { setFehler({ fehler: 'eingabe', meldung: 'Das Foto liess sich nicht öffnen.' }); }
  }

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

  // Der Text liegt zusätzlich in der Zwischenablage, falls LinkedIn das Fenster leer öffnet
  async function inLinkedin() {
    window.open(linkedinUrl(v.text), '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(v.text);
      setHinweis('LinkedIn ist in einem neuen Tab offen. Ist das Beitragsfenster leer, füg den Text mit Strg+V ein, er liegt in der Zwischenablage.');
    } catch {
      setHinweis('LinkedIn ist in einem neuen Tab offen. Ist das Beitragsfenster leer, kopier den Text hier mit «Text kopieren».');
    }
  }

  async function ueberarbeiten(wunsch: string) {
    if (laeuft) return;
    setLaeuft(`Claude überarbeitet den Post: ${wunsch.split(':')[0]}`); setFehler(null); setHinweis(null);
    const r = await rufStrom('/api/ai/ueberarbeiten', { entwurfId: entwurf.id, variante: nr, wunsch }, setStrom);
    setStrom(null); setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    if (!r.daten) { setFehler({ fehler: 'antwort_unlesbar', meldung: 'Claude hat keinen Text geliefert. Versuche es noch einmal.' }); return; }
    setzeVariante({ text: r.daten, hook: null, folien: null });
  }

  async function hookPruefen() {
    setLaeuft('Claude prüft den ersten Satz'); setFehler(null); setHinweis(null);
    const r = await ruf<Hook>('/api/ai/hook', { entwurfId: entwurf.id, variante: nr });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setzeVariante({ hook: r.daten });
  }

  async function hookNehmen(vorschlag: string) {
    const neu = await hookUebernehmen(entwurf.id, nr, vorschlag);
    if (!neu) { setFehler({ fehler: 'unbekannt', meldung: 'Der Einstieg liess sich nicht übernehmen. Lade die Seite neu.' }); return; }
    setzeVariante(neu);
    setHinweis('Neuer Einstieg übernommen' + (neu.hook ? `, der Post steht jetzt bei ${neu.hook.note} von 10` : '') + '. Lies den Übergang zum zweiten Satz einmal gegen.');
  }

  async function karussell() {
    setLaeuft('Claude baut das Karussell'); setFehler(null); setHinweis(null);
    const r = await ruf<{ folien: Folie[] }>('/api/ai/karussell', { entwurfId: entwurf.id, variante: nr });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setzeVariante({ folien: r.daten.folien });
  }

  function bildzeile(wert: string) {
    setzeVariante({ bildzeile: ohneEszett(wert).slice(0, BILDZEILE_MAX) });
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
            {strom === null && <small className={'laenge' + (laenge.zuLang ? ' zuviel' : '')}>{laenge.zeichen} von {LINKEDIN_MAX} Zeichen</small>}
          </div>
          {laenge.zuLang > 0 && strom === null && <p className="notice" role="alert">LinkedIn nimmt höchstens {LINKEDIN_MAX} Zeichen an. Dieser Post ist {laenge.zuLang} Zeichen zu lang. Klick auf «Kürzer» oder wähl in den Einstellungen nur eine Sprache.</p>}
          {v.hook && <HookKarte k={v.hook} satz={hookVon(v.text)} laeuft={!!laeuft} nimm={hookNehmen} />}
          <div className="card">
            <h2>Bild zum Post</h2>
            <p className="small">Mit eurer Bildvorlage. Lade es herunter und häng es in LinkedIn an den Post an.</p>
            <canvas id="bild" ref={canvas} className="bild" width={1200} height={1200} role="img" aria-label="Bild zum Post mit Logo und der Schlagzeile" />
            <div className="field">
              <label htmlFor="bildzeile">Schlagzeile auf dem Bild</label>
              <input type="text" id="bildzeile" value={v.bildzeile || ''} maxLength={BILDZEILE_MAX}
                onChange={(e) => bildzeile(e.target.value)} onBlur={() => { void bildzeileSpeichern(entwurf.id, nr, v.bildzeile || ''); }} />
            </div>
            <div className="row">
              {bildUrl
                ? <a className="btn outline small" href={bildUrl} download="linkedin-post-bild.png">Bild herunterladen</a>
                : <p className="dim">Klick mit der rechten Maustaste auf das Bild und wähl «Bild speichern unter».</p>}
              <label className="btn small datei">{foto ? 'Anderes Foto' : 'Eigenes Foto als Hintergrund'}
                <input type="file" accept="image/*" className="versteckt" onChange={(e) => fotoWaehlen(e.target.files?.[0])} /></label>
              {foto && <button type="button" className="btn small" onClick={() => setFoto(null)}>Foto entfernen</button>}
            </div>
            <p className="dim">Echte Fotos vom Team oder vom Einsatz wirken auf LinkedIn oft stärker als Grafiken. Zeig keine Kunden, Bildschirme mit Daten oder Personen ohne deren Einverständnis.</p>
          </div>
          {v.folien && (
            <FolienKarte folien={v.folien} vorgaben={vorgaben} serie={entwurf.serie} laeuft={!!laeuft} setHinweis={setHinweis} setFehler={setFehler}
              aendern={(f, speichern) => { setzeVariante({ folien: f }); if (speichern) void folienSpeichern(entwurf.id, nr, f); }} />
          )}
        </div>
        <div className="tools">
          <button type="button" className="btn primary" disabled={!!laeuft} onClick={kopieren}>Text kopieren</button>
          <button type="button" className="btn outline" disabled={!!laeuft} onClick={inLinkedin}>In LinkedIn öffnen</button>
          <p className="dim">Öffnet LinkedIn in einem neuen Tab mit deinem Text im Beitragsfenster. Dort hängst du das Bild an. Willst du noch nicht posten, schliess das Fenster mit dem X und wähl «Als Entwurf speichern». Die App veröffentlicht nichts selbst.</p>
          <div className="pair">
            {WUENSCHE.map((w) => <button key={w} type="button" className="btn small" disabled={!!laeuft} onClick={() => ueberarbeiten(w)}>{w}</button>)}
          </div>
          <button type="button" className="btn outline" disabled={!!laeuft} onClick={hookPruefen}>{v.hook ? 'Ersten Satz neu prüfen' : 'Ersten Satz prüfen'}</button>
          <button type="button" className="btn outline" disabled={!!laeuft} onClick={karussell}>{v.folien ? 'Karussell neu erstellen' : 'Karussell-PDF erstellen'}</button>
          <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
          <div className="card check">
            <h2>Bitte vor dem Posten prüfen</h2>
            {entwurf.pruefen.length
              ? <ul>{entwurf.pruefen.map((p, i) => <li key={i}>{p}</li>)}</ul>
              : <p className="small">Claude hat nichts Auffälliges gefunden. Lies trotzdem einmal gegen.</p>}
            {vertraulich && <p className="notice" role="alert">{vertraulich}</p>}
            {gesperrt.length > 0 && <p className="notice">Im Text stehen Wörter, die ihr nicht verwenden wollt: {gesperrt.join(', ')}.</p>}
            {quelleUrl && <p className="small">Quelle: <a href={quelleUrl} target="_blank" rel="noopener noreferrer">{entwurf.quelle?.titel || quelleUrl}</a></p>}
          </div>
          <BoostKarte entwurf={entwurf} nr={nr} laeuft={!!laeuft} setLaeuft={setLaeuft} setFehler={setFehler} setHinweis={setHinweis} />
          {!entwurf.angebot && (
            <div className="field" style={{ maxWidth: 420 }}>
              <label htmlFor="saeule">Themensäule</label>
              <select id="saeule" value={saeule} onChange={(e) => { setSaeule(e.target.value); void saeuleSpeichern(entwurf.id, e.target.value); }}>
                {SAEULEN.slice(0, 3).map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
          )}
          {entwurf.angebot && (
            <div className="card">
              <h2>Wenn sich jemand meldet</h2>
              <p className="small">Dieser Post bietet an: «{entwurf.angebot}». {vorgaben.kontaktweg === 'Kommentar-Stichwort'
                ? `Kommt ein Kommentar mit «${kontaktStichwort(vorgaben)}», schlägt dir der Kommentar-Helfer die Antwort und die Direktnachricht vor.`
                : 'Antworte am selben Tag, solange das Interesse frisch ist.'}</p>
              <Link className="btn small" style={{ alignSelf: 'flex-start' }} href={`/kommentare?entwurf=${entwurf.id}`}>Zum Kommentar-Helfer</Link>
            </div>
          )}
          <div className="card">
            <h2>Klingt das nach KI?</h2>
            {muster.length ? (
              <>
                <p className="small">An diesen Stellen erkennen Leser oft Maschinentext:</p>
                <ul className="funde">{muster.map((m, i) => <li key={i}><span>«{m.stelle}»</span><small>{m.grund}</small></li>)}</ul>
                <button type="button" className="btn small" disabled={!!laeuft} onClick={() => ueberarbeiten('Natürlicher: Schreib diese Stellen so um, wie ein Mensch sie sagen würde: ' + muster.map((m) => '«' + m.stelle + '»').join(', '))}>Diese Stellen umschreiben</button>
              </>
            ) : <p className="small">Keine der typischen Muster gefunden: keine Gedankenstriche, Floskeln oder Emoji-Listen.</p>}
            <p className="dim">Die Prüfung kennt nur bekannte Muster. Am natürlichsten wird der Text mit deiner Stilvorlage im Firmenprofil und eigenen Einzelheiten in den Rückfragen.</p>
          </div>
          <p className="dim">Das Tool soll keine Zahlen, Kunden oder Zitate erfinden. Verlass dich trotzdem nicht blind darauf.</p>
          <button type="button" className="btn" disabled={!!laeuft} onClick={() => (neuBeginnen ? neuBeginnen() : router.push('/'))}>Neuen Post beginnen</button>
        </div>
      </div>
    </div>
  );
}
