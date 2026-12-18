import { redirect } from 'next/navigation';
import { getMitgliedschaft, getUser } from '@/lib/supabase/server';
import { AppLogo } from '@/components/logo';
import { FirmaAnlegen } from './firma/formular';

export default async function Start() {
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
  return <main><h1>LinkedIn Post Generator</h1></main>;
}
