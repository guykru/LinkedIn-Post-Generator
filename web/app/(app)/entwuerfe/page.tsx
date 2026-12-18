import Link from 'next/link';
import { supabaseAufServer } from '@/lib/supabase/server';
import type { Variante } from '@/lib/post-logic';
import { entwurfLoeschen } from '../aktionen';

export default async function Entwuerfe() {
  const db = await supabaseAufServer();
  const { data } = await db.from('entwuerfe').select('id, titel, ton, varianten, erstellt').order('erstellt', { ascending: false }).limit(50);
  const liste = (data ?? []) as { id: string; titel: string; ton: string; varianten: Variante[]; erstellt: string }[];
  return (
    <div className="col">
      <div>
        <h1>Meine Entwürfe</h1>
        <p className="lead">Alles, was du erzeugt hast. Nur du siehst diese Liste.</p>
      </div>
      {liste.length ? (
        <div className="grid">
          {liste.map((d) => (
            <div className="card" key={d.id}>
              <div className="rubrik">{String(d.erstellt ?? '').slice(0, 10).split('-').reverse().join('.')}{d.ton ? `, ${d.ton}` : ''}</div>
              <h2>{d.titel || 'Ohne Titel'}</h2>
              <p className="small">{String(d.varianten?.[0]?.text ?? '').slice(0, 140)} …</p>
              <div className="row">
                <Link className="btn outline small" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href={`/entwuerfe/${d.id}`}>Öffnen</Link>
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
          <Link className="btn primary" style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href="/">Neuen Post beginnen</Link>
        </div>
      )}
    </div>
  );
}
