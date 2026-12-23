'use client';
import { useState } from 'react';
import { baueWochenIcs, BILD_SCHRIFTEN, EMOJIS, KONTAKTWEGE, LAENGEN, LOGO_POSITIONEN, SPRACHEN, ANREDEN, TOENE, normEinstellungen, type Einstellungen } from '@/lib/post-logic';
import { einstellungenSpeichern } from '@/app/(app)/aktionen';
import { Chips } from './auswahl';
import { Status } from './status';

// Trennlinie über die ganze Breite des aufklappbaren Abschnitts
const TRENNER = { height: 1, background: 'var(--line)', margin: '4px -18px' };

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
    if (r.fehler) { setFehler(r.fehler); return; }
    // Zeigen, was wirklich gespeichert ist: Der Server kürzt und bereinigt wie normEinstellungen
    setE(normEinstellungen(e));
    setHinweis(r.ok ?? null);
  }
  function wochenIcs() {
    const heute = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    const url = URL.createObjectURL(new Blob([baueWochenIcs(heute, new Date().toISOString())], { type: 'text/calendar' }));
    const a = document.createElement('a'); a.href = url; a.download = 'linkedin-wochenstart.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setHinweis('Kalenderdatei gespeichert. Öffne sie, dann erinnert Outlook dich jeden Montag um 8 Uhr an deine LinkedIn-Woche.');
  }
  const text = (id: string, label: string, k: keyof Einstellungen, platz: string, hilfe?: string, max = 200) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={String(e[k] ?? '')} placeholder={platz} maxLength={max} disabled={gesperrt} onChange={(x) => setze(k, x.target.value as never)} />
      {hilfe && <p className="dim">{hilfe}</p>}
    </div>
  );

  const liste = (id: string, label: string, k: keyof Einstellungen, platz: string, hilfe?: string, max = 600) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={3} value={String(e[k] ?? '')} placeholder={platz} maxLength={max} disabled={gesperrt} onChange={(x) => setze(k, x.target.value as never)} />
      {hilfe && <p className="dim">{hilfe}</p>}
    </div>
  );
  const farbe = (id: string, label: string, k: 'bildAkzent' | 'bildGrund') => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="row"><input type="color" id={id} value={e[k]} disabled={gesperrt} onChange={(x) => setze(k, x.target.value)} /><span className="dim">{e[k].toUpperCase()}</span></div>
    </div>
  );

  return (
    <>
      <p className="small">{verwalter ? 'Gelten für alle Posts aller Personen in eurer Firma.' : 'Diese Vorgaben gelten für alle Posts. Ändern kann sie euer Verwalter.'}</p>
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
      <div className="trenner" style={TRENNER} />
      {text('e-fest', 'Feste Hashtags der Firma', 'hashtagsFest', '#flexunite', 'Stehen unter jedem Post und zählen zur Anzahl Hashtags oben. Claude ergänzt nur so viele passende, wie danach noch Platz haben.')}
      {text('e-signatur', 'Feste Schlusszeile', 'signatur', 'Mehr auf flexunite.ch', 'Steht am Ende jedes Posts, vor den Hashtags.')}
      {text('e-verboten', 'Wörter, die nie vorkommen sollen', 'verboten', 'Synergie, Gamechanger', 'Mit Komma trennen. Die App warnt, wenn eines trotzdem im Text steht.', 400)}
      {text('e-lieblinge', 'Begriffe, die ihr gerne verwendet', 'lieblinge', 'digitaler Arbeitsplatz', 'Claude verwendet sie, wo sie natürlich passen.', 400)}
      <div className="trenner" style={TRENNER} />
      <div>
        <h2>Serien</h2>
        <p className="small">Wiederkehrende Formate. Jede Folge bekommt denselben Aufbau und dieselbe Zeile auf dem Bild, die App zählt mit.</p>
      </div>
      {liste('e-serien', 'Eure Serien, eine pro Zeile', 'serien', 'Tech-Tipp der Woche\nAus dem Maschinenraum', undefined, 600)}
      <div className="trenner" style={TRENNER} />
      <div>
        <h2>Anfragen gewinnen</h2>
        <p className="small">Für Posts mit dem Ziel «Anfragen gewinnen». Die App verwendet nur, was hier steht, und erfindet nichts dazu.</p>
      </div>
      {liste('e-angebote', 'Eure Angebote, eines pro Zeile', 'angebote', 'Checkliste für die Citrix-Migration\n20 Minuten Kurz-Check eurer Umgebung, kostenlos', 'Klein und greifbar wirkt am besten: etwas, das man in einer Nachricht schicken oder in 20 Minuten erledigen kann.', 800)}
      <Chips titel="So melden sich Interessierte" optionen={KONTAKTWEGE} wert={e.kontaktweg} waehle={(o) => setze('kontaktweg', o)} gesperrt={gesperrt} />
      {e.kontaktweg === 'Kommentar-Stichwort' && text('e-stichwort', 'Stichwort für die Kommentare', 'kontaktStichwort', 'INFO', 'Ein kurzes Wort. Wer es unter den Post schreibt, bekommt das Angebot per Nachricht. Der Kommentar-Helfer erkennt es und schreibt dir die Nachricht vor.', 20)}
      {e.kontaktweg === 'Buchungslink' && text('e-adresse', 'Link zur Terminbuchung', 'kontaktAdresse', 'https://…', 'LinkedIn zeigt Posts mit Link oft weniger Leuten, das Kommentar-Stichwort bringt meist mehr.')}
      {e.kontaktweg === 'E-Mail' && text('e-adresse', 'E-Mail-Adresse', 'kontaktAdresse', 'kontakt@…')}
      <div className="trenner" style={TRENNER} />
      <div>
        <h2>Bildvorlage</h2>
        <p className="small">Gilt für das Bild zum Post und für die Karussell-Folien.</p>
      </div>
      <div className="split">
        {farbe('e-akzent', 'Akzentfarbe', 'bildAkzent')}
        {farbe('e-grund', 'Hintergrund', 'bildGrund')}
      </div>
      <Chips titel="Platz des Logos" optionen={LOGO_POSITIONEN} wert={e.bildLogo} waehle={(o) => setze('bildLogo', o)} gesperrt={gesperrt} />
      <Chips titel="Schrift" optionen={BILD_SCHRIFTEN} wert={e.bildSchrift} waehle={(o) => setze('bildSchrift', o)} gesperrt={gesperrt} />
      <div className="trenner" style={TRENNER} />
      <div>
        <h2>Wochenstart-Autopilot</h2>
        <p className="small">Beim ersten Öffnen der App in einer neuen Woche schreibt Claude jeder Person zwei Entwürfe, zuerst aus ihrer Ideen-Box, sonst aus den Themen der Woche, und plant sie auf die nächsten guten Tage ein. Veröffentlicht wird nichts. Jeder Entwurf zählt als Post gegen das Monatslimit der Person.</p>
      </div>
      <div className="chips" role="group" aria-label="Wochenstart-Autopilot">
        {([['aus', 'Aus, nur von Hand'], ['an', 'Jede Woche automatisch']] as const).map(([w, t]) => (
          <button key={w} type="button" className="chip" aria-pressed={e.autopilot === w} disabled={gesperrt} onClick={() => setze('autopilot', w)}>{t}</button>
        ))}
      </div>
      <button type="button" className="btn small" style={{ alignSelf: 'flex-start' }} onClick={wochenIcs}>Montags-Erinnerung für Outlook</button>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
      {verwalter && <div className="row"><button type="button" className="btn primary small" disabled={!!laeuft} onClick={speichern}>Einstellungen speichern</button></div>}
    </>
  );
}
