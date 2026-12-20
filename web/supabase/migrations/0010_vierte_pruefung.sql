-- Befunde der vierten Prüfung vom 20.12.2026.

-- Befund 4: Eine gezählte Überarbeitung darf nur der Server zurückgeben, und nur wenn die KI keinen Text geliefert hat.
-- Vorher konnte jede Person die Funktion direkt aufrufen und so die Grenze von fünf Überarbeitungen umgehen.
-- Nachweis ist dasselbe Schloss, das auch die Themenliste schützt: Nur der Server kann es aus seinem Geheimnis
-- ableiten, die Datenbank kennt nur den Hash. Ist noch kein Schloss hinterlegt, wird nichts zurückgegeben.
drop function public.ueberarbeitung_zuruecknehmen(uuid);
create function public.ueberarbeitung_zuruecknehmen(p_entwurf uuid, p_schloss text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_firma uuid := public.meine_firma();
  v_hash text;
begin
  if v_firma is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if p_schloss is null or length(p_schloss) < 20 then raise exception 'ohne Schloss'; end if;
  select s.themen_schloss into v_hash from public.firmenschluessel s where s.firma_id = v_firma;
  if v_hash is null or v_hash <> encode(sha256(convert_to(p_schloss, 'UTF8')), 'hex') then raise exception 'falsches Schloss'; end if;
  update public.entwuerfe e set ueberarbeitungen = e.ueberarbeitungen - 1
  where e.id = p_entwurf and e.user_id = auth.uid() and e.firma_id = v_firma and e.ueberarbeitungen > 0;
end $$;

revoke all on function public.ueberarbeitung_zuruecknehmen(uuid, text) from public, anon;
grant execute on function public.ueberarbeitung_zuruecknehmen(uuid, text) to authenticated;

-- Befund 7: Eine Person kann ihr Konto löschen. Ihre Entwürfe, ihr Verbrauch und die Mitgliedschaft gehen mit.
-- Die geschätzten Kosten bleiben der Firma: Sonst setzte Löschen und neu Anmelden das Monatsbudget zurück.
-- Der letzte Verwalter einer Firma mit weiteren Mitgliedern muss zuerst jemand anderen zum Verwalter machen.
-- Wer allein in seiner Firma ist, löscht die Firma mit.
alter table public.kosten drop constraint kosten_user_id_fkey;

create function public.konto_loeschen() returns void
language plpgsql security definer set search_path = public as $$
declare
  v_ich uuid := auth.uid();
  m record;
begin
  if v_ich is null then raise exception 'nicht angemeldet'; end if;
  select * into m from public.mitglieder where user_id = v_ich for update;
  if found then
    if not exists (select 1 from public.mitglieder x where x.firma_id = m.firma_id and x.user_id <> v_ich) then
      delete from public.firmen where id = m.firma_id;
    elsif m.rolle = 'verwalter' and not exists (
      select 1 from public.mitglieder x where x.firma_id = m.firma_id and x.rolle = 'verwalter' and x.user_id <> v_ich
    ) then
      raise exception 'der letzte Verwalter kann sein Konto nicht löschen';
    end if;
  end if;
  delete from auth.users where id = v_ich;
end $$;

revoke all on function public.konto_loeschen() from public, anon;
grant execute on function public.konto_loeschen() to authenticated;
