import Link from 'next/link';
import { supabaseAufServer } from '@/lib/supabase/server';
import { IdeeFesthalten } from '@/components/ideen-box';
import { ideeLoeschen } from '../aktionen';

type Zeile = { id: string; text: string; erstellt: string; verwendet: string | null };
const datum = (d: string) => String(d).slice(0, 10).split('-').reverse().join('.');

function Loeschen({ i }: { i: Zeile }) {
  return (
    <form action={ideeLoeschen}>
      <input type="hidden" name="id" value={i.id} />
      <button className="btn small" aria-label={`Idee «${i.text.slice(0, 40)}» löschen`}>Löschen</button>
    </form>
  );
}

export default async function Ideen() {
  const db = await supabaseAufServer();
  const { data } = await db.from('ideen').select('id, text, erstellt, verwendet').order('erstellt', { ascending: false }).limit(200);
  const alle = (data ?? []) as Zeile[];
  const offen = alle.filter((i) => !i.verwendet);
  const erledigt = alle.filter((i) => i.verwendet);
  return (
    <div className="col">
      <div>
        <h1>Ideen-Box</h1>
        <p className="lead">Halte fest, was dir im Alltag auffällt, auch unterwegs vom Handy aus. Beim nächsten Post ist der Stoff schon da. Nur du siehst deine Ideen.</p>
      </div>
      <IdeeFesthalten />
      {offen.length ? (
        <div className="grid">
          {offen.map((i) => (
            <div className="card" key={i.id}>
              <div className="rubrik">{datum(i.erstellt)}</div>
              <p>{i.text}</p>
              <div className="row">
                <Link className="btn outline small" href={`/?idee=${i.id}`}>Daraus einen Post machen</Link>
                <Loeschen i={i} />
              </div>
            </div>
          ))}
        </div>
      ) : <p className="small">Noch keine offenen Ideen. Ein Satz reicht, die Rückfragen holen den Rest aus dir heraus.</p>}
      {erledigt.length > 0 && (
        <details className="card abschnitt">
          <summary><h2>Schon verwendet</h2><span className="dim">{erledigt.length}</span></summary>
          <div className="inhalt">
            <ul className="plan">{erledigt.map((i) => <li key={i.id}><span className="titel">{i.text}</span><Loeschen i={i} /></li>)}</ul>
          </div>
        </details>
      )}
    </div>
  );
}
