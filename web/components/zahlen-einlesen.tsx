'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { leseCsv, leseXlsx, linkedinZahlen } from '@/lib/post-logic';
import { zahlenSpeichern } from '@/app/(app)/aktionen';
import { Status } from './status';

/** Liest den Export von LinkedIn im Browser. Zum Server gehen nur Link, Datum und Zahlen je Post. */
export function ZahlenEinlesen() {
  const router = useRouter();
  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [hinweis, setHinweis] = useState<string | null>(null);
  async function einlesen(datei: File | undefined) {
    if (!datei) return;
    setLaeuft('Die App liest die Zahlen von LinkedIn'); setFehler(null); setHinweis(null);
    try {
      const tabellen = /\.csv$/i.test(datei.name) ? [leseCsv(await datei.text())] : (await leseXlsx(new Uint8Array(await datei.arrayBuffer()))).map((b) => b.zeilen);
      const zahlen = linkedinZahlen(tabellen);
      if (!zahlen.length) { setFehler('In der Datei stehen keine Posts mit Link. Nimm den Export von LinkedIn unter «Analysen», Bereich «Beiträge».'); return; }
      const r = await zahlenSpeichern(zahlen);
      if (r.fehler) setFehler(r.fehler); else { setHinweis(r.ok ?? null); router.refresh(); }
    } catch (e) {
      setFehler(e instanceof Error && e.message ? e.message : 'Die Datei liess sich nicht lesen.');
    } finally {
      setLaeuft(null);
    }
  }
  return (
    <div className="card">
      <h2>Zahlen von LinkedIn einlesen</h2>
      <p className="small">Statt von Hand eintragen: In LinkedIn unter «Analysen» bei den Beiträgen auf «Exportieren» klicken und die Excel-Datei hier wählen. Die App ordnet die Posts über den Link zu, sonst über den Tag, an dem der Entwurf geplant und gepostet war.</p>
      <label className="btn small datei" style={{ alignSelf: 'flex-start' }}>Datei wählen (xlsx oder csv)
        <input type="file" accept=".xlsx,.csv" className="versteckt" disabled={!!laeuft} onChange={(e) => { void einlesen(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      <Status laeuft={laeuft} fehler={fehler} hinweis={hinweis} />
    </div>
  );
}
