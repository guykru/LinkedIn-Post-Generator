import { getMitgliedschaft, getUser, supabaseAufServer } from '@/lib/supabase/server';
import { ProfilFormular } from '@/components/profil-formular';

export default async function Profil() {
  const [user, m] = [await getUser(), await getMitgliedschaft()];
  if (!user || !m) return null;
  const db = await supabaseAufServer();
  const { data: p } = await db.from('firmenprofile').select('was, wen, tabu').eq('firma_id', m.firmaId).maybeSingle();
  const { data: s } = await db.from('personen').select('stil').eq('user_id', user.id).maybeSingle();
  return (
    <div className="col">
      <div>
        <h1>Firmenprofil</h1>
        <p className="lead">Einmal ausfüllen. Danach passt jeder Post zu eurer Firma und zu deiner Stimme.</p>
      </div>
      <ProfilFormular profil={{ was: p?.was ?? '', wen: p?.wen ?? '', tabu: p?.tabu ?? '' }} stil={s?.stil ?? ''} verwalter={m.rolle === 'verwalter'} />
    </div>
  );
}
