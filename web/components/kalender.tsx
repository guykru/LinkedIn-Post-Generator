'use client';
import { useState } from 'react';
import Link from 'next/link';
import { SAEULEN, baueIcs, gueltigerTermin, istGuterTag, kalenderWochen, naechsteTermine, themenMix } from '@/lib/post-logic';
import { datumText, type EntwurfKurz } from '@/lib/entwurf-kurz';
import { entwurfGepostet, entwurfPlanen } from '@/app/(app)/aktionen';
import { Status } from './status';

const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export type MixEintrag = { erstellt: string; geplant: string | null; gepostet: boolean; angebot: string | null; saeule: string | null };

function MixKarte({ quelle }: { quelle: MixEintrag[] }) {
  const mix = themenMix(quelle);
  if (!mix.gesamt) return null;
  const max = Math.max(...Object.values(mix.anzahl), 1);
  return (
    <div className="card mix">
      <h2>Themen-Mix</h2>
      <p className="small">{mix.gesamt === 1 ? 'Dein letzter Post' : `Deine letzten ${mix.gesamt} Posts`} mit Termin oder schon gepostet, nach Themensäule. Gut gemischt bleiben Leser dran.</p>
      <ul className="mix-liste">
        {SAEULEN.map((s) => (
          <li key={s}><span>{s}</span><span className="balken" role="img" aria-label={`${mix.anzahl[s]} Posts`}><span style={{ width: `${Math.round((mix.anzahl[s] / max) * 100)}%` }} /></span><strong>{mix.anzahl[s]}</strong></li>
        ))}
      </ul>
      {mix.hinweise.map((t) => <p key={t} className="notice">{t}</p>)}
    </div>
  );
}

export function Kalender({ entwuerfe, heute, mixQuelle = [] }: { entwuerfe: EntwurfKurz[]; heute: string; mixQuelle?: MixEintrag[] }) {
  const [liste, setListe] = useState(entwuerfe);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const offen = liste.filter((d) => !d.gepostet);
  const geplant = offen.filter((d) => d.geplant).sort((a, b) => a.geplant!.localeCompare(b.geplant!));
  const ohne = offen.filter((d) => !d.geplant).slice(0, 12);
  const wochen = kalenderWochen(heute, 4);
  const frei = naechsteTermine(heute, geplant.map((d) => d.geplant!), 1)[0];
  const faellig = geplant.filter((d) => d.geplant! <= heute);
  const titel = (d: EntwurfKurz) => d.titel || 'Ohne Titel';

  async function plane(d: EntwurfKurz, datum: string | null) {
    setListe((alt) => alt.map((x) => (x.id === d.id ? { ...x, geplant: datum } : x)));
    setHinweis(datum ? `«${titel(d)}» ist für ${datumText(datum)} eingeplant.` : 'Termin entfernt.');
    await entwurfPlanen(d.id, datum);
  }
  // Erst beim Verlassen des Felds oder mit Enter planen, sonst plant schon die erste Ziffer des Jahres
  function planeAusFeld(d: EntwurfKurz, wert: string) {
    if (!wert) return;
    const datum = gueltigerTermin(wert, heute);
    if (datum) void plane(d, datum);
    else setHinweis('Wähle ein Datum ab heute, höchstens zwei Jahre voraus.');
  }
  async function gepostet(d: EntwurfKurz) {
    setListe((alt) => alt.map((x) => (x.id === d.id ? { ...x, gepostet: true } : x)));
    setHinweis('Als gepostet markiert. Trag später unter «Meine Entwürfe» ein, wie er lief.');
    await entwurfGepostet(d.id);
  }
  function ics() {
    const text = baueIcs(geplant.map((d) => ({ id: d.id, datum: d.geplant!, titel: titel(d) })), new Date());
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
    const a = document.createElement('a'); a.href = url; a.download = 'linkedin-posts.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setHinweis('Kalenderdatei gespeichert. Öffne sie, dann trägt Outlook die Termine mit Erinnerung um 8 Uhr ein.');
  }

  return (
    <div className="col breit">
      <div>
        <h1>Redaktionskalender</h1>
        <p className="lead">Verteil deine Entwürfe auf die Wochen. Dienstag bis Donnerstag am Morgen lesen auf LinkedIn die meisten mit. Posten musst du selbst, die App erinnert dich.</p>
      </div>
      {faellig.length > 0 && <div className="ok">Heute dran: {faellig.map((d, i) => <span key={d.id}>{i ? ', ' : ''}<Link href={`/entwuerfe/${d.id}`}>{titel(d)}</Link></span>)}</div>}
      <Status hinweis={hinweis} />
      <div className="kalender" role="table" aria-label="Die nächsten vier Wochen">
        <div className="woche kopf" role="row">{TAGE.map((t, i) => <div key={t} role="columnheader" className={i >= 1 && i <= 3 ? 'gut' : undefined}>{t}</div>)}</div>
        {wochen.map((w) => (
          <div className="woche" role="row" key={w[0]}>
            {w.map((tag) => (
              <div key={tag} role="cell" className={'tag' + (istGuterTag(tag) ? ' gut' : '') + (tag === heute ? ' heute' : '') + (tag < heute ? ' vorbei' : '')}>
                <span className="nr">{Number(tag.slice(8))}{tag.slice(8) === '01' || tag === wochen[0][0] ? '. ' + new Date(tag + 'T12:00:00').toLocaleDateString('de-CH', { month: 'short' }) : ''}</span>
                {geplant.filter((d) => d.geplant === tag).map((d) => <Link key={d.id} className="eintrag" title={titel(d)} href={`/entwuerfe/${d.id}`}><span>{titel(d)}</span></Link>)}
              </div>
            ))}
          </div>
        ))}
      </div>
      <MixKarte quelle={mixQuelle} />
      <div className="row">
        <button type="button" className="btn" disabled={!geplant.length} onClick={ics}>Erinnerungen für Outlook herunterladen</button>
        <span className="dim">{geplant.length ? `${geplant.length} geplant` : 'Noch nichts geplant'}</span>
      </div>
      {geplant.length > 0 && (
        <div className="card">
          <h2>Geplant</h2>
          <ul className="plan">
            {geplant.map((d) => (
              <li key={d.id}>
                <span className="wann">{datumText(d.geplant!)}</span>
                <Link className="titel" href={`/entwuerfe/${d.id}`}>{titel(d)}</Link>
                <span className="row">
                  <button type="button" className="btn small" onClick={() => gepostet(d)}>Ist gepostet</button>
                  <button type="button" className="btn small" onClick={() => plane(d, null)}>Termin entfernen</button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card">
        <h2>Ohne Termin</h2>
        {ohne.length ? (
          <ul className="plan">
            {ohne.map((d) => (
              <li key={d.id}>
                <Link className="titel" href={`/entwuerfe/${d.id}`}>{titel(d)}</Link>
                <span className="row">
                  <button type="button" className="btn outline small" onClick={() => plane(d, frei)}>Auf {datumText(frei)}</button>
                  <input type="date" aria-label={`Anderes Datum für «${titel(d)}»`} min={heute} onBlur={(e) => planeAusFeld(d, e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') planeAusFeld(d, e.currentTarget.value); }} />
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="small">{liste.length ? 'Alle Entwürfe sind eingeplant oder gepostet.' : 'Noch keine Entwürfe. Schreib zuerst einen Post, dann lässt er sich hier einplanen.'}</p>}
      </div>
    </div>
  );
}
