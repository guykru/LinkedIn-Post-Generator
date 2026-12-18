'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BRANCHEN, FOKUS_MAX, LAENGEN, THEMENGEBIETE, TOENE, normFokus, ohneEszett, safeUrl, type Einstellungen, type Laenge, type Thema, type Ton, type Variante } from '@/lib/post-logic';
import { ruf, type ApiFehler } from '@/lib/api';
import { Chips } from './auswahl';
import { Status } from './status';
import { Ergebnis, type EntwurfAnsicht } from './ergebnis';

export function Themen({ vorgaben }: { vorgaben: Einstellungen }) {
  const router = useRouter();
  const branche = BRANCHEN[0];
  const [ton, setTon] = useState<Ton>(vorgaben.ton);
  const [laenge, setLaenge] = useState<Laenge>(vorgaben.laenge);
  const [liste, setListe] = useState<Thema[]>([]);
  const [stand, setStand] = useState('');
  const [ohneSuche, setOhneSuche] = useState(false);
  const [gebiet, setGebiet] = useState('Alles');
  const [eigen, setEigen] = useState('');
  const [gesucht, setGesucht] = useState('');
  const [meinung, setMeinung] = useState<Record<string, string>>({});
  const [entwurf, setEntwurf] = useState<EntwurfAnsicht | null>(null);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<ApiFehler | null>(null);

  async function suchen() {
    const fokus = normFokus(gebiet === 'Eigenes' ? eigen : gebiet);
    if (gebiet === 'Eigenes' && !fokus) { setFehler({ fehler: 'eingabe', meldung: 'Schreib ein Thema ins Feld, zum Beispiel «Backup» oder «Windows 11».' }); return; }
    setLaeuft('Claude sucht aktuelle Themen im Netz. Das dauert bis zu einer Minute'); setFehler(null);
    const r = await ruf<{ themen: Thema[]; stand: string; ohneSuche: boolean; fokus: string }>('/api/ai/themen', { branche, fokus });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setListe(r.daten.themen); setStand(r.daten.stand); setOhneSuche(r.daten.ohneSuche); setGesucht(r.daten.fokus);
  }

  async function schreiben(thema: Thema) {
    setLaeuft('Claude schreibt drei Varianten zum Thema'); setFehler(null);
    const r = await ruf<{ id: string; varianten: Variante[]; pruefen: string[] }>('/api/ai/post', { ton, laenge, branche, thema, meinung: meinung[thema.titel] ?? '' });
    setLaeuft(null);
    if (!r.ok) { setFehler(r.fehler); return; }
    setEntwurf({ ...r.daten, quelle: thema.quelle_url ? { titel: thema.quelle_titel || thema.quelle_url, url: thema.quelle_url } : null });
    router.refresh();
  }

  if (entwurf) return <Ergebnis entwurf={entwurf} vorgaben={vorgaben} />;

  return (
    <div className="col">
      <div>
        <h1>Diese Woche aktuell</h1>
        <p className="lead">Claude sucht im Netz nach frischen Themen für {branche}. Zu jedem Thema schreibt es dir einen Entwurf, der zu eurem Firmenprofil passt. Die Liste über alle Gebiete gilt für die ganze Woche.</p>
      </div>
      <div className="panel">
        <Chips titel="Suchgebiet" optionen={[...THEMENGEBIETE, 'Eigenes']} wert={gebiet} waehle={setGebiet} />
        {gebiet === 'Eigenes' && (
          <div className="field" style={{ maxWidth: 420 }}>
            <label htmlFor="gebiet-eigen">Eigenes Thema</label>
            <input type="text" id="gebiet-eigen" value={eigen} maxLength={FOKUS_MAX} placeholder="z. B. Backup, Windows 11, Intune" onChange={(e) => setEigen(ohneEszett(e.target.value))} />
          </div>
        )}
        <p className="dim">{gebiet === 'Alles' ? 'Claude sucht quer durch die Branche.' : 'Claude sucht nur Themen zu diesem Gebiet. Gibt es diese Woche wenig dazu, kommen weniger Themen.'}</p>
        <div className="trenner" />
        <div className="split">
          <Chips titel="Ton" optionen={TOENE} wert={ton} waehle={setTon} />
          <Chips titel="Länge" optionen={LAENGEN} wert={laenge} waehle={setLaenge} />
        </div>
      </div>
      <div className="row">
        <button type="button" className={liste.length ? 'btn' : 'btn primary'} disabled={!!laeuft} onClick={suchen}>{liste.length ? 'Neu suchen' : 'Aktuelle Themen suchen'}</button>
        {stand && <span className="dim">Woche ab {stand.split('-').reverse().join('.')}, {gesucht ? `Suchgebiet ${gesucht}` : 'alle Gebiete'}</span>}
      </div>
      <Status laeuft={laeuft} fehler={fehler} />
      {ohneSuche && liste.length > 0 && <p className="notice">Die Websuche war nicht verfügbar. Diese Themen stammen aus Claudes Gedächtnis und können veraltet sein. Bitte besonders gründlich prüfen.</p>}
      {liste.length > 0 ? (
        <div className="grid">
          {liste.map((t, i) => {
            const url = safeUrl(t.quelle_url);
            return (
              <div className="card" key={i}>
                {t.rubrik && <div className="rubrik">{t.rubrik}</div>}
                <h2>{t.titel}</h2>
                {t.warum && <p className="small">{t.warum}</p>}
                <p className="dim">Quelle: {url ? <a href={url} target="_blank" rel="noopener noreferrer">{t.quelle_titel || url}</a> : (t.quelle_titel || 'keine Angabe')}</p>
                <div className="field">
                  <label htmlFor={`m${i}`} className="dim">Deine Meinung dazu in einem Satz (freiwillig)</label>
                  <input type="text" id={`m${i}`} maxLength={300} value={meinung[t.titel] ?? ''} onChange={(e) => setMeinung((alt) => ({ ...alt, [t.titel]: e.target.value }))} />
                </div>
                <button type="button" className="btn outline small" style={{ alignSelf: 'flex-start' }} disabled={!!laeuft} onClick={() => schreiben(t)}>Entwurf schreiben</button>
              </div>
            );
          })}
        </div>
      ) : (!laeuft && <p className="small">Noch keine Themen geladen. Die Suche startet erst, wenn du auf den Knopf drückst.</p>)}
    </div>
  );
}
