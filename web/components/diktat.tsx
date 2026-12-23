'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { mitDiktat } from '@/lib/post-logic';

type Erkennung = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void;
};
type ErkennungKlasse = new () => Erkennung;
const klasse = (): ErkennungKlasse | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: ErkennungKlasse; webkitSpeechRecognition?: ErkennungKlasse };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
// Gibt es die Spracherkennung? Auf dem Server nie, im Browser je nachdem
const nichts = () => () => {};
const useErkennung = () => useSyncExternalStore(nichts, () => !!klasse(), () => false);
const FEHLER_TIPP = 'Diktiere mit Windows-Taste + H (Mac: zweimal die Fn-Taste).';

/** Mikrofon-Knopf mit der Spracherkennung des Browsers. Ohne Unterstützung im Browser erscheint er nicht. */
export function Diktat({ wert, setze, englisch, meldung }: { wert: string; setze: (t: string) => void; englisch?: boolean; meldung: (t: string | null) => void }) {
  const da = useErkennung();
  const [an, setAn] = useState(false);
  const laufend = useRef<Erkennung | null>(null);
  const aktuell = useRef(wert);
  useEffect(() => { aktuell.current = wert; }, [wert]);
  useEffect(() => () => laufend.current?.stop(), []);
  if (!da) return null;
  function umschalten() {
    if (laufend.current) { laufend.current.stop(); laufend.current = null; setAn(false); return; }
    const K = klasse(); if (!K) return;
    const er = new K();
    er.lang = englisch ? 'en-US' : 'de-CH'; er.continuous = true; er.interimResults = false;
    er.onresult = (ev) => {
      let t = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) t += ev.results[i][0].transcript;
      const neu = mitDiktat(aktuell.current, t);
      aktuell.current = neu; setze(neu);
    };
    er.onerror = (ev) => {
      meldung(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? `Das Mikrofon ist hier nicht freigegeben. Erlaube es im Browser, oder ${FEHLER_TIPP.toLowerCase()}`
        : ev.error === 'no-speech' ? 'Nichts gehört. Sprich nach dem Klick einfach los.' : `Die Spracherkennung hat nicht geklappt. ${FEHLER_TIPP}`);
      laufend.current = null; setAn(false);
    };
    er.onend = () => { if (laufend.current === er) { laufend.current = null; setAn(false); } };
    try { er.start(); laufend.current = er; setAn(true); meldung('Sprich jetzt. Ein zweiter Klick beendet die Aufnahme.'); }
    catch { meldung('Die Spracherkennung liess sich nicht starten.'); }
  }
  return <button type="button" className={`btn small diktat${an ? ' an' : ''}`} aria-pressed={an} onClick={umschalten}>{an ? 'Aufnahme beenden' : 'Einsprechen'}</button>;
}

export function DiktatHinweis() {
  const da = useErkennung();
  return <p className="dim">{da
    ? 'Beim Einsprechen schickt der Browser den Ton an seinen Erkennungsdienst (Edge: Microsoft, Chrome: Google). Ohne Mikrofon-Knopf geht es auch mit Windows-Taste + H.'
    : 'Lieber reden als tippen? Diktiere mit Windows-Taste + H (Mac: zweimal die Fn-Taste), das geht in jedem Feld.'}</p>;
}
