-- Themen gehören zur Firma. So kann niemand Themen schreiben, die eine andere Firma zu sehen bekommt.
delete from public.themen;
alter table public.themen add column firma_id uuid not null references public.firmen(id) on delete cascade;
alter table public.themen drop constraint themen_branche_woche_key;
alter table public.themen add constraint themen_firma_branche_woche_key unique (firma_id, branche, woche);

drop policy themen_lesen on public.themen;
create policy themen_lesen on public.themen for select to authenticated using (firma_id = public.meine_firma());

-- Speichert die Themen der Woche für die eigene Firma. Die erste Liste der Woche bleibt stehen.
create function public.themen_speichern(p_branche text, p_woche date, p_themen jsonb, p_ohne_suche boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.meine_firma() is null then raise exception 'nicht Mitglied einer Firma'; end if;
  if jsonb_typeof(p_themen) <> 'array' or pg_column_size(p_themen) > 20000 then raise exception 'ungültige Themenliste'; end if;
  insert into public.themen (firma_id, branche, woche, themen, ohne_suche)
  values (public.meine_firma(), left(p_branche, 80), p_woche, p_themen, p_ohne_suche)
  on conflict (firma_id, branche, woche) do nothing;
end $$;
revoke all on function public.themen_speichern(text, date, jsonb, boolean) from public, anon;
grant execute on function public.themen_speichern(text, date, jsonb, boolean) to authenticated;
