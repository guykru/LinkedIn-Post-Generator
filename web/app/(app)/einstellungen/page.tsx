import { getMitgliedschaft, supabaseAufServer } from '@/lib/supabase/server';
import { ladeStand } from '@/lib/stand';
import { Einladen, Limit, Schluessel } from '@/components/einstellungen';
import { einladungLoeschen } from '../aktionen';

export default async function Einstellungen() {
  const m = await getMitgliedschaft();
  if (!m) return null;
  const stand = await ladeStand();
  const appStand = process.env.NEXT_PUBLIC_APP_STAND || 'lokal gebaut';
  const verwalter = m.rolle === 'verwalter';
  const db = await supabaseAufServer();
  const uebersicht = verwalter ? ((await db.rpc('mitglieder_uebersicht')).data ?? []) as { user_id: string; email: string; rolle: string; posts: number }[] : [];
  const einladungen = verwalter ? ((await db.from('einladungen').select('id, email, rolle').is('eingeloest', null)).data ?? []) as { id: string; email: string; rolle: string }[] : [];

  return (
    <div className="col">
      <div>
        <h1>Einstellungen</h1>
        <p className="lead">{verwalter ? 'Schlüssel, Monatslimit und Mitglieder eurer Firma.' : 'Dein Stand in diesem Monat. Schlüssel und Limit pflegt euer Verwalter.'}</p>
      </div>
      <div className="card">
        <h2>Dein Monat</h2>
        <p className="small">{stand.posts} von {stand.limit} Posts diesen Monat</p>
      </div>
      {verwalter && (
        <>
          <Schluessel endung={stand.endung} />
          <Limit limit={stand.limit} />
          <div className="card">
            <h2>Verbrauch in diesem Monat</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead><tr style={{ textAlign: 'left', color: 'var(--dim)' }}><th scope="col">Person</th><th scope="col">Rolle</th><th scope="col">Posts</th></tr></thead>
              <tbody>
                {uebersicht.map((u) => (
                  <tr key={u.user_id} style={{ borderTop: '1px solid var(--line)' }}>
                    <td style={{ padding: '8px 0', overflowWrap: 'anywhere' }}>{u.email}</td>
                    <td>{u.rolle === 'verwalter' ? 'Verwalter' : 'Mitglied'}</td>
                    <td>{u.posts} von {stand.limit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h2>Mitglieder einladen</h2>
            <p className="small">Die Person meldet sich mit genau dieser Adresse an und gehört dann zu eurer Firma. Eine Mail verschickt die App dafür nicht, gib der Person die Adresse der App weiter.</p>
            <Einladen />
            {einladungen.length > 0 && (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {einladungen.map((e) => (
                  <li key={e.id} className="row" style={{ justifyContent: 'space-between', borderTop: '1px solid var(--line)', padding: '8px 0' }}>
                    <span className="small" style={{ overflowWrap: 'anywhere' }}>{e.email}, {e.rolle === 'verwalter' ? 'Verwalter' : 'Mitglied'}, noch nicht angemeldet</span>
                    <form action={einladungLoeschen}><input type="hidden" name="id" value={e.id} /><button className="btn small" aria-label={`Einladung für ${e.email} zurückziehen`}>Zurückziehen</button></form>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      <p className="stand">Stand {appStand}</p>
    </div>
  );
}
