'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BRANCHEN, LAENGEN, MAX_INPUT, TOENE, ZIELE, angebotListe, kontaktStichwort, serienListe, ideePasst, type Einstellungen, type Idee, type Laenge, type Ton } from '@/lib/post-logic';
import { datumText } from '@/lib/entwurf-kurz';
import { ideeVerwenden } from '@/app/(app)/aktionen';
import { Diktat, DiktatHinweis } from './diktat';
import { ruf, type ApiFehler } from '@/lib/api';
import { Chips, Schritte } from './auswahl';
import { Status } from './status';
import { Ergebnis, type EntwurfAnsicht } from './ergebnis';

type WochenEntwurf = { id: string; titel: string; geplant: string | null };

export function Generator({ vorgaben, ideen = [], idee = null, woche = [] }: { vorgaben: Einstellungen; ideen?: Idee[]; idee?: Idee | null; woche?: WochenEntwurf[] }) {
  const router = useRouter();
  const [schritt, setSchritt] = useState<1 | 2 | 3>(1);
  const [stichworte, setStichworte] = useState(idee?.text ?? '');
  const [gewaehlt, setGewaehlt] = useState<Idee | null>(idee);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [wochenListe, setWochenListe] = useState<WochenEntwurf[]>(woche);
  const autopilotGestartet = useRef(false);
  const [ton, setTon] = useState<Ton>(vorgaben.ton);
  const [laenge, setLaenge] = useState<Laenge>(vorgaben.laenge);
  const [branche, setBranche] = useState(BRANCHEN[0]);
  const [art, setArt] = useState<'Stichworte' | 'Ticket oder Notiz'>('Stichworte');
  const [notiz, setNotiz] = useState('');
  const [ziel, setZiel] = useState(ZIELE[0]);
  const serien = serienListe(vorgaben.serien);
  const angebote = angebotListe(vorgaben.angebote);
  const [serie, setSerie] = useState('');
  const [angebot, setAngebot] = useState(angebote[0] ?? '');
  const notizModus = art === 'Ticket oder Notiz';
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
    if (notizModus && !notiz.trim()) { setFehler('Füg zuerst das Ticket, die Störungsnotiz oder den Changelog ein.'); return; }
    if (ziel === 'Anfragen gewinnen' && !angebot) { setFehler('Hinterlege zuerst ein Angebot in den Einstellungen.'); return; }
    setLaeuft('Claude schreibt drei Varianten'); setFehler(null);
    const r = await ruf<EntwurfAnsicht>('/api/ai/post', {
      stichworte: notizModus ? '' : stichworte, notiz: notizModus ? notiz : '', ton, laenge, branche, ziel, angebot: ziel === 'Anfragen gewinnen' ? angebot : '', serie,
      antworten: notizModus ? [] : fragen.map((frage, i) => ({ frage, antwort: antworten[i] ?? '' })),
    });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setEntwurf({ ...r.daten, quelle: null }); setSchritt(3);
    // Wer den Text ganz ersetzt hat, hat die Idee nicht verbraucht
    if (gewaehlt && !notizModus) { if (ideePasst(gewaehlt.text, stichworte)) await ideeVerwenden(gewaehlt.id); setGewaehlt(null); }
    router.refresh();
  }

  async function wochenstart(automatisch: boolean) {
    setLaeuft('Wochenstart: Claude schreibt zwei Entwürfe für diese Woche'); setFehler(null); setHinweis(null);
    const r = await ruf<{ entwuerfe: WochenEntwurf[]; schon: boolean }>('/api/ai/wochenstart', { branche, automatisch });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    if (r.daten.schon) { router.refresh(); return; }
    setWochenListe(r.daten.entwuerfe);
    const geplant = r.daten.entwuerfe.filter((d) => d.geplant).map((d) => datumText(d.geplant!));
    setHinweis(`${automatisch ? 'Wochenstart: ' : ''}${r.daten.entwuerfe.length === 1 ? 'Ein Entwurf liegt' : `${r.daten.entwuerfe.length} Entwürfe liegen`} bereit${geplant.length ? `, eingeplant am ${geplant.join(' und ')}` : ''}. Lies sie vor dem Posten durch.`);
    router.refresh();
  }

  // Der Autopilot läuft beim ersten Öffnen einer neuen Woche, wenn die Firma ihn eingeschaltet hat
  useEffect(() => {
    if (vorgaben.autopilot !== 'an' || woche.length || autopilotGestartet.current) return;
    autopilotGestartet.current = true;
    const t = setTimeout(() => { void wochenstart(true); }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function neu() {
    setEntwurf(null); setGewaehlt(null); setStichworte(''); setNotiz(''); setFragen([]); setSchritt(1); setFehler(null);
  }

  if (schritt === 3 && entwurf) return <Ergebnis entwurf={entwurf} kopf={notizModus ? undefined : <Schritte schritt={3} />} neuBeginnen={neu} vorgaben={vorgaben} />;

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
      {!notizModus && <Schritte schritt={1} />}
      <div>
        <h1>Worüber willst du posten?</h1>
        <p className="lead">{notizModus ? 'Aus einem gelösten Ticket wird eine Geschichte, von der andere etwas haben.' : 'Zwei, drei Stichworte reichen. Den Rest fragt dich das Tool.'}</p>
      </div>
      <div className="neu"><div className="neu-haupt">
      <div className="panel">
      <Chips titel="Grundlage" optionen={['Stichworte', 'Ticket oder Notiz'] as const} wert={art} waehle={setArt} />
      {notizModus ? (
        <>
          <div className="field">
            <label htmlFor="notiz">Ticket, Störungsnotiz oder Changelog</label>
            <textarea id="notiz" rows={7} maxLength={MAX_INPUT} value={notiz} placeholder="Einfach einfügen, so wie es im Ticketsystem steht" onChange={(e) => setNotiz(e.target.value)} />
          </div>
          <Diktat wert={notiz} setze={setNotiz} englisch={vorgaben.sprache === 'Englisch'} meldung={setHinweis} />
          <p className="dim">Claude macht daraus eine Geschichte ohne Kundennamen, Rechnernamen und Ticketnummern. Die App warnt, falls doch etwas durchrutscht.</p>
        </>
      ) : (
        <>
          <div className="field">
            <label htmlFor="stich">Deine Stichworte</label>
            <textarea id="stich" rows={3} maxLength={MAX_INPUT} value={stichworte} placeholder="z. B. Citrix-Migration am Wochenende, Montag lief alles" onChange={(e) => setStichworte(e.target.value)} />
          </div>
          <div className="row"><Diktat wert={stichworte} setze={setStichworte} englisch={vorgaben.sprache === 'Englisch'} meldung={setHinweis} /><DiktatHinweis /></div>
        </>
      )}
      <div className="trenner" />
      <div className="split">
        <Chips titel="Ton" optionen={TOENE} wert={ton} waehle={setTon} />
        <Chips titel="Länge" optionen={LAENGEN} wert={laenge} waehle={setLaenge} />
      </div>
      <div className="split">
        <Chips titel="Ziel" optionen={ZIELE} wert={ziel} waehle={setZiel} />
        {serien.length > 0 && (
          <div className="field" style={{ minWidth: 220, maxWidth: 420 }}>
            <label htmlFor="serie">Serie</label>
            <select id="serie" value={serie} onChange={(e) => setSerie(e.target.value)}>
              <option value="">Keine Serie</option>
              {serien.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        )}
      </div>
      {ziel === 'Anfragen gewinnen' && (angebote.length ? (
        <>
          <div className="field" style={{ maxWidth: 420 }}>
            <label htmlFor="angebot">Was bietest du an?</label>
            <select id="angebot" value={angebot} onChange={(e) => setAngebot(e.target.value)}>{angebote.map((a) => <option key={a}>{a}</option>)}</select>
          </div>
          <p className="dim">{vorgaben.kontaktweg === 'Kommentar-Stichwort'
            ? `Der Post endet mit dem Aufruf, «${kontaktStichwort(vorgaben)}» in die Kommentare zu schreiben. Jeder Kommentar bringt dem Post mehr Reichweite.`
            : vorgaben.kontaktweg === 'Direktnachricht' ? 'Der Post endet mit dem Aufruf, dir eine Direktnachricht zu schreiben.'
              : vorgaben.kontaktAdresse ? `Der Post endet mit: ${vorgaben.kontaktAdresse}` : `In den Einstellungen fehlt noch die Adresse für «${vorgaben.kontaktweg}». Bis dahin nimmt die App das Kommentar-Stichwort.`}</p>
        </>
      ) : (
        <p className="notice">Damit ein Post Anfragen bringt, braucht er ein echtes Angebot, zum Beispiel eine Checkliste oder einen Kurz-Check. Die App erfindet keines. <Link href="/einstellungen">Angebote in den Einstellungen hinterlegen</Link></p>
      ))}
      <div className="field" style={{ maxWidth: 320 }}>
        <label htmlFor="branche">Branche</label>
        <select id="branche" value={branche} onChange={(e) => setBranche(e.target.value)}>
          {BRANCHEN.map((b) => <option key={b}>{b}</option>)}
          {['Handwerk', 'Beratung', 'Industrie'].map((b) => <option key={b} disabled>{b} (kommt später)</option>)}
        </select>
      </div>
      </div>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
      <div className="row">
        {notizModus
          ? <button type="button" className="btn primary" disabled={!!laeuft} onClick={schreiben}>Drei Varianten schreiben</button>
          : <button type="button" className="btn primary" disabled={!!laeuft} onClick={rueckfragen}>Weiter zu den Rückfragen</button>}
        <Link className="btn" href="/themen">Keine Idee? Aktuelle Themen ansehen</Link>
      </div>
      </div>
      <aside className="neu-seite" aria-label="Ideen und Wochenstart">
        {ideen.length > 0 && !notizModus && (
          <div className="card">
            <h2>Aus deiner Ideen-Box</h2>
            <ul className="zuletzt">
              {ideen.map((i) => (
                <li key={i.id}><button type="button" onClick={() => { setStichworte(i.text); setGewaehlt(i); setArt('Stichworte'); }}><span>{i.text}</span><small>nehmen</small></button></li>
              ))}
            </ul>
            <Link className="linkknopf" href="/ideen">Alle Ideen ansehen</Link>
          </div>
        )}
        <div className="card">
          <h2>Wochenstart</h2>
          {wochenListe.length ? (
            <>
              <p className="small">Für diese Woche liegen bereit:</p>
              <ul className="zuletzt">{wochenListe.map((d) => <li key={d.id}><Link href={`/entwuerfe/${d.id}`}><span>{d.titel || 'Ohne Titel'}</span><small>{d.geplant ? datumText(d.geplant) : 'ohne Termin'}</small></Link></li>)}</ul>
            </>
          ) : (
            <>
              <p className="small">Zwei Entwürfe für diese Woche, aus deiner Ideen-Box und aktuellen Themen, gleich eingeplant.{vorgaben.autopilot === 'an' ? '' : ' Unter «Einstellungen» kann euer Verwalter das jede Woche automatisch einschalten.'}</p>
              <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} disabled={!!laeuft} onClick={() => wochenstart(false)}>Zwei Entwürfe vorbereiten</button>
            </>
          )}
        </div>
        {!notizModus && (
          <div className="card">
            <h2>Gute Stichworte</h2>
            <ul className="tipps">
              <li><strong>Was ist passiert?</strong> Ein Projekt, ein Fehler, eine Frage vom Kunden.</li>
              <li><strong>Was war überraschend?</strong> Daran bleiben Leser hängen.</li>
              <li><strong>Wem hilft es?</strong> Zum Beispiel IT-Leitern oder Kollegen im Support.</li>
            </ul>
            <p className="dim">Zahlen und Namen gibst du selbst vor. Das Tool soll keine erfinden.</p>
          </div>
        )}
      </aside>
      </div>
    </div>
  );
}
