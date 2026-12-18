'use client';
import { useState } from 'react';
import { EMOJIS, LAENGEN, SPRACHEN, ANREDEN, TOENE, type Einstellungen } from '@/lib/post-logic';
import { einstellungenSpeichern } from '@/app/(app)/aktionen';
import { Chips } from './auswahl';
import { Status } from './status';

/** Vorgaben der Firma für alle Posts. Verwalter ändern sie, Mitglieder sehen sie. */
export function Schreibvorgaben({ werte, verwalter }: { werte: Einstellungen; verwalter: boolean }) {
  const [e, setE] = useState<Einstellungen>(werte);
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const setze = <K extends keyof Einstellungen>(k: K, v: Einstellungen[K]) => { setE((alt) => ({ ...alt, [k]: v })); setHinweis(null); };
  const gesperrt = !verwalter || !!laeuft;

  async function speichern() {
    setLaeuft('Die Einstellungen werden gespeichert'); setFehler(null); setHinweis(null);
    const r = await einstellungenSpeichern({ ...e });
    setLaeuft(null);
    if (r.fehler) setFehler(r.fehler); else setHinweis(r.ok ?? null);
  }
  const text = (id: string, label: string, k: keyof Einstellungen, platz: string, hilfe?: string, max = 200) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={String(e[k] ?? '')} placeholder={platz} maxLength={max} disabled={gesperrt} onChange={(x) => setze(k, x.target.value as never)} />
      {hilfe && <p className="dim">{hilfe}</p>}
    </div>
  );

  return (
    <div className="panel">
      <div>
        <h2>Schreibvorgaben der Firma</h2>
        <p className="small">{verwalter ? 'Gelten für alle Posts aller Personen in eurer Firma.' : 'Diese Vorgaben gelten für alle Posts. Ändern kann sie euer Verwalter.'}</p>
      </div>
      <div className="split">
        <Chips titel="Ton als Vorgabe" optionen={TOENE} wert={e.ton} waehle={(o) => setze('ton', o)} gesperrt={gesperrt} />
        <Chips titel="Länge als Vorgabe" optionen={LAENGEN} wert={e.laenge} waehle={(o) => setze('laenge', o)} gesperrt={gesperrt} />
      </div>
      <div className="split">
        <Chips titel="Sprache" optionen={SPRACHEN} wert={e.sprache} waehle={(o) => setze('sprache', o)} gesperrt={gesperrt} />
        <Chips titel="Anrede" optionen={ANREDEN} wert={e.anrede} waehle={(o) => setze('anrede', o)} gesperrt={gesperrt} />
      </div>
      <div className="split">
        <Chips titel="Emojis" optionen={EMOJIS} wert={e.emojis} waehle={(o) => setze('emojis', o)} gesperrt={gesperrt} />
        <div className="field">
          <label htmlFor="e-hashtags">Anzahl Hashtags</label>
          <input id="e-hashtags" type="number" min={0} max={5} value={e.hashtagZahl} disabled={gesperrt} style={{ maxWidth: 120 }}
            onChange={(x) => setze('hashtagZahl', Math.max(0, Math.min(5, Math.round(Number(x.target.value)) || 0)))} />
        </div>
      </div>
      <div className="trenner" />
      {text('e-fest', 'Feste Hashtags der Firma', 'hashtagsFest', '#flexunite', 'Stehen unter jedem Post, zusätzlich zu den passenden.')}
      {text('e-signatur', 'Feste Schlusszeile', 'signatur', 'Mehr auf flexunite.ch', 'Steht am Ende jedes Posts, vor den Hashtags.')}
      {text('e-verboten', 'Wörter, die nie vorkommen sollen', 'verboten', 'Synergie, Gamechanger', 'Mit Komma trennen. Die App warnt, wenn eines trotzdem im Text steht.', 600)}
      {text('e-lieblinge', 'Begriffe, die ihr gerne verwendet', 'lieblinge', 'digitaler Arbeitsplatz', 'Claude verwendet sie, wo sie natürlich passen.', 600)}
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
      {verwalter && <div className="row"><button type="button" className="btn primary small" disabled={!!laeuft} onClick={speichern}>Einstellungen speichern</button></div>}
    </div>
  );
}
