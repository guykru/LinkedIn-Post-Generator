import { Anmeldeformular } from './formular';
import { AppLogo } from '@/components/logo';

export default async function Anmelden({ searchParams }: PageProps<'/anmelden'>) {
  const suche = await searchParams;
  const linkFehler = suche.fehler === 'link';
  const geloescht = suche.geloescht === '1';
  return (
    <div className="einzel">
      <div className="card">
        <AppLogo groesse={56} />
        <h1>Anmelden</h1>
        <p className="lead">Gib deine E-Mail-Adresse ein. Du bekommst einen Link, mit dem du ohne Passwort angemeldet bist.</p>
        {geloescht && <p className="ok" role="status">Dein Konto ist gelöscht.</p>}
        {linkFehler && <p className="fehler" role="alert">Der Link ist abgelaufen oder wurde schon benutzt. Fordere einen neuen an.</p>}
        <Anmeldeformular />
      </div>
    </div>
  );
}
