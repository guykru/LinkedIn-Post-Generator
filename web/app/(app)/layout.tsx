import { redirect } from 'next/navigation';
import { getMitgliedschaft, getUser } from '@/lib/supabase/server';
import { ladeStand } from '@/lib/stand';
import { AppLogo, FlexuniteWortmarke } from '@/components/logo';
import { Menu } from '@/components/menu';
import { FirmaAnlegen } from '@/components/firma-anlegen';
import { abmelden } from './aktionen';

export default async function AppLayout({ children }: LayoutProps<'/'>) {
  const user = await getUser();
  if (!user) redirect('/anmelden');
  const mitglied = await getMitgliedschaft();
  if (!mitglied) {
    return (
      <div className="einzel">
        <div className="card">
          <AppLogo groesse={56} />
          <h1>Firma anlegen</h1>
          <p className="lead">Du bist noch in keiner Firma. Lege deine Firma an, du wirst ihr Verwalter und kannst danach Kolleginnen und Kollegen einladen.</p>
          <FirmaAnlegen />
          <p className="dim">Wurdest du eingeladen? Dann melde dich mit der Adresse an, an die die Einladung ging.</p>
        </div>
      </div>
    );
  }
  const stand = await ladeStand();
  return (
    <div className="shell">
      <nav className="side" aria-label="Hauptmenü">
        <div className="brand">
          <AppLogo groesse={40} />
          <p className="appname">LinkedIn Post Generator</p>
          <FlexuniteWortmarke />
          <p className="tagline">LinkedIn-Posts, die nach dir klingen</p>
        </div>
        <Menu />
        <div className="storage">
          <p className="small">{stand.posts} von {stand.limit} Posts diesen Monat</p>
          <div className={`meter${stand.posts >= stand.limit ? ' voll' : ''}`} aria-hidden="true"><span style={{ width: `${Math.min(100, Math.round((stand.posts / Math.max(1, stand.limit)) * 100))}%` }} /></div>
          <p className="dim">{user.email}</p>
          <form action={abmelden}><button className="linkknopf">Abmelden</button></form>
        </div>
      </nav>
      <main id="main">{children}</main>
    </div>
  );
}
