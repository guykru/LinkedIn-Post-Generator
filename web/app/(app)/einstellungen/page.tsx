import { getMitgliedschaft, supabaseAufServer } from '@/lib/supabase/server';
import { ladeFirmaKosten, ladeStand, usd } from '@/lib/stand';
import { Einladen, Kostenrahmen, Limit, MeineDaten, Schluessel, Verlassen } from '@/components/einstellungen';
import { einladungLoeschen } from '../aktionen';
import { Schreibvorgaben } from '@/components/schreibvorgaben';
import { Abschnitt } from '@/components/abschnitt';
import { normEinstellungen } from '@/lib/post-logic';

export default async function Einstellungen() {
  const m = await getMitgliedschaft();
  if (!m) return null;
  const stand = await ladeStand();
  const appStand = process.env.NEXT_PUBLIC_APP_STAND || 'lokal gebaut';
  const verwalter = m.rolle === 'verwalter';
  const db = await supabaseAufServer();
  const uebersicht = verwalter
    ? ((await db.rpc('mitglieder_uebersicht')).data ?? []) as { user_id: string; email: string; rolle: string; posts: number; usd: number | string }[]
    : [];
  const kosten = verwalter ? await ladeFirmaKosten() : null;
  const vorgaben = normEinstellungen((await db.from('firmenprofile').select('einstellungen').eq('firma_id', m.firmaId).maybeSingle()).data?.einstellungen);
  const einladungen = verwalter ? ((await db.from('einladungen').select('id, email, rolle').is('eingeloest', null)).data ?? []) as { id: string; email: string; rolle: string }[] : [];
  // Allein in der Firma: Mit dem Konto geht auch die Firma
  const allein = ((await db.from('mitglieder').select('user_id', { count: 'exact', head: true }).eq('firma_id', m.firmaId)).count ?? 1) <= 1;
  const anteil = kosten ? Math.min(100, Math.round((kosten.kostenUsd / Math.max(1, kosten.budgetUsd)) * 100)) : 0;

  return (
    <div className="col">
      <div>
        <h1>Einstellungen</h1>
        <p className="lead">{verwalter ? 'Schreibvorgaben, Schlüssel, Budget, Grenzen und Mitglieder eurer Firma.' : 'Dein Stand in diesem Monat. Schlüssel, Budget und Grenzen pflegt euer Verwalter.'}</p>
      </div>
      <div className="card">
        <h2>Dein Monat</h2>
        <p className="small">{stand.posts} von {stand.limit} Posts diesen Monat</p>
        <p className="small">Hilfsaufrufe heute {stand.hilfenHeute} von {stand.hilfenProTag}</p>
        {kosten && (
          <>
            <p className="small">KI-Kosten der Firma diesen Monat: {usd(kosten.kostenUsd)} von {usd(kosten.budgetUsd)} USD</p>
            <div className={`meter${kosten.kostenUsd >= kosten.budgetUsd ? ' voll' : ''}`} aria-hidden="true"><span style={{ width: `${anteil}%` }} /></div>
            <p className="dim">Geschätzt aus Tokens und Listenpreisen, massgebend ist die Abrechnung in der Anthropic Console.</p>
          </>
        )}
      </div>
      <Abschnitt titel="Schreibvorgaben der Firma" stand={verwalter ? 'Ton, Länge, Hashtags, Serien, Bild' : 'nur lesen'}>
        <Schreibvorgaben werte={vorgaben} verwalter={verwalter} />
      </Abschnitt>
      {verwalter && (
        <>
          <Abschnitt titel="KI-Schlüssel der Firma" stand={stand.endung ? `endet auf ••••${stand.endung}` : 'fehlt noch'} offen={!stand.endung}>
            <Schluessel endung={stand.endung} />
          </Abschnitt>
          <Abschnitt titel="Budget und Grenzen" stand={kosten ? `${usd(kosten.budgetUsd)} USD, ${stand.limit} Posts, ${kosten.hilfenProTag} Hilfen` : undefined}>
            {kosten && <Kostenrahmen budgetUsd={kosten.budgetUsd} hilfenProTag={kosten.hilfenProTag} />}
            <Limit limit={stand.limit} />
          </Abschnitt>
          <Abschnitt titel="Verbrauch in diesem Monat" stand={kosten ? `${usd(kosten.kostenUsd)} USD` : undefined}>
            <table>
              <thead><tr><th scope="col">Person</th><th scope="col">Rolle</th><th scope="col">Posts</th><th scope="col">KI-Kosten</th></tr></thead>
              <tbody>
                {uebersicht.map((u) => (
                  <tr key={u.user_id}>
                    <td>{u.email}</td>
                    <td>{u.rolle === 'verwalter' ? 'Verwalter' : 'Mitglied'}</td>
                    <td>{u.posts} von {stand.limit}</td>
                    <td>{usd(Number(u.usd))} USD</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dim">Geschätzt aus Tokens und Listenpreisen, massgebend ist die Abrechnung in der Anthropic Console.</p>
          </Abschnitt>
          <Abschnitt titel="Mitglieder einladen" stand={einladungen.length ? `${einladungen.length} offen` : undefined}>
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
          </Abschnitt>
        </>
      )}
      <Abschnitt titel="Firma verlassen">
        <Verlassen />
      </Abschnitt>
      <Abschnitt titel="Meine Daten und Konto">
        <MeineDaten allein={allein} />
      </Abschnitt>
      <p className="stand">Stand {appStand}</p>
    </div>
  );
}
