import Link from 'next/link';
import { supabaseAufServer } from '@/lib/supabase/server';
import { saeuleVon, wirkung, type Ergebnis } from '@/lib/post-logic';
import { ENTWURF_KURZ, datumText, type EntwurfKurz } from '@/lib/entwurf-kurz';
import { ErgebnisEintragen } from '@/components/ergebnis-form';
import { ZahlenEinlesen } from '@/components/zahlen-einlesen';

const ergebnisText = (e: Partial<Ergebnis>) => [e.reaktionen ? `${e.reaktionen} Reaktionen` : null, e.kommentare ? `${e.kommentare} Kommentare` : null,
  e.interaktionen ? `${e.interaktionen} Interaktionen` : null, e.aufrufe ? `${e.aufrufe} Aufrufe` : null].filter(Boolean).join(', ') || 'noch keine Zahlen';
import { entwurfLoeschen } from '../aktionen';

function LernKarte({ liste }: { liste: EntwurfKurz[] }) {
  const mit = liste.filter((d) => wirkung(d.ergebnis) > 0).sort((a, b) => wirkung(b.ergebnis) - wirkung(a.ergebnis));
  if (!mit.length) return <p className="dim">Trag bei geposteten Entwürfen ein, wie sie gelaufen sind. Die App schreibt neue Posts dann eher so wie deine stärksten.</p>;
  return (
    <div className="card lern">
      <h2>Die App lernt aus {mit.length} {mit.length === 1 ? 'Post' : 'Posts'}</h2>
      <p className="small">Neue Posts orientieren sich in Länge, Aufbau und Einstieg an deinen stärksten. Ein Kommentar zählt dabei dreimal so viel wie eine Reaktion.</p>
      <ol>
        {mit.slice(0, 3).map((d, i) => (
          <li key={d.id} className={i < 2 ? 'vorbild' : undefined}>
            <strong>{d.titel || 'Ohne Titel'}</strong>{' '}
            <span className="dim">{ergebnisText(d.ergebnis!)}{i < 2 ? ', dient als Vorbild' : ''}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default async function Entwuerfe() {
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select(ENTWURF_KURZ).order('erstellt', { ascending: false }).limit(50);
  const liste = (data ?? []) as EntwurfKurz[];
  return (
    <div className="col">
      <div>
        <h1>Meine Entwürfe</h1>
        <p className="lead">Alles, was du erzeugt hast. Nur du siehst diese Liste.</p>
      </div>
      {liste.length > 0 && <div className="zweispaltig"><div className="spalte"><LernKarte liste={liste} /></div><div className="spalte"><ZahlenEinlesen /></div></div>}
      {liste.length ? (
        <div className="grid">
          {liste.map((d) => (
            <div className="card" key={d.id}>
              <div className="rubrik">{[String(d.erstellt ?? '').slice(0, 10).split('-').reverse().join('.'), saeuleVon(d), d.autopilot ? 'Wochenstart' : null, d.serie ? `${d.serie.name} ${d.serie.nr}` : null,
                d.gepostet ? 'gepostet' : d.geplant ? `geplant für ${datumText(d.geplant)}` : null].filter(Boolean).join(', ')}</div>
              <h2>{d.titel || 'Ohne Titel'}</h2>
              <p className="small">{String(d.varianten?.[0]?.text ?? '').slice(0, 140)} …</p>
              <ErgebnisEintragen id={d.id} varianten={d.varianten} ergebnis={d.ergebnis} link={d.linkedin_url} />
              <div className="row">
                <Link className="btn outline small" href={`/entwuerfe/${d.id}`}>Öffnen</Link>
                <form action={entwurfLoeschen}>
                  <input type="hidden" name="id" value={d.id} />
                  <button className="btn small" aria-label={`Entwurf «${d.titel || 'Ohne Titel'}» löschen`}>Löschen</button>
                </form>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card">
          <p className="small">Noch keine Entwürfe. Dein erster Post ist drei Minuten entfernt.</p>
          <Link className="btn primary" style={{ alignSelf: 'flex-start' }} href="/">Neuen Post beginnen</Link>
        </div>
      )}
    </div>
  );
}
