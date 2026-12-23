-- Funktionen vom 23.12.2026: Ideen-Box, Themensäulen, Kollegen-Boost, Zahlen von LinkedIn und Wochenstart-Autopilot.

-- 1. Entwürfe: Themensäule, Link zum geposteten Post, Ideen für Kommentare der Kollegen und die Woche des Autopiloten.
--    Säule, Link und Boost darf die Person selbst ändern, die Woche des Autopiloten setzt nur entwurf_speichern.
alter table public.entwuerfe
  add column saeule text check (saeule is null or saeule in ('Fachwissen', 'Hinter den Kulissen', 'Persönlich', 'Angebot')),
  add column linkedin_url text check (linkedin_url is null or (length(linkedin_url) <= 400 and linkedin_url ~ '^https://([a-z0-9-]+\.)*linkedin\.com/')),
  add column boost jsonb check (boost is null or (jsonb_typeof(boost) = 'array' and jsonb_array_length(boost) <= 4 and length(boost::text) <= 2000)),
  add column autopilot date;
grant update (saeule, linkedin_url, boost) on public.entwuerfe to authenticated;
create index entwuerfe_autopilot on public.entwuerfe (user_id, autopilot) where autopilot is not null;

drop function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb, jsonb);
create function public.entwurf_speichern(p_buchung uuid, p_titel text, p_ton text, p_varianten jsonb, p_pruefen jsonb, p_quelle jsonb, p_extra jsonb default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  b record;
  neu uuid;
  x jsonb := coalesce(p_extra, '{}'::jsonb);
begin
  update public.buchungen y set eingeloest = true
  where y.id = p_buchung and y.user_id = auth.uid() and not y.eingeloest
  returning y.firma_id into b;
  if not found then raise exception 'keine gültige Buchung'; end if;
  if jsonb_typeof(p_varianten) <> 'array' or pg_column_size(p_varianten) > 60000 or pg_column_size(coalesce(p_pruefen, '[]'::jsonb)) > 20000
     or jsonb_typeof(x) <> 'object' then
    raise exception 'ungültiger Entwurf';
  end if;
  insert into public.entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen, quelle, serie, angebot, aus_notiz, saeule, autopilot, geplant)
  values (auth.uid(), b.firma_id, left(coalesce(p_titel, ''), 200), left(coalesce(p_ton, ''), 40), p_varianten, coalesce(p_pruefen, '[]'::jsonb), p_quelle,
    case when jsonb_typeof(x->'serie') = 'object' then x->'serie' end,
    left(nullif(x->>'angebot', ''), 300),
    coalesce((x->>'aus_notiz')::boolean, false),
    case when x->>'saeule' in ('Fachwissen', 'Hinter den Kulissen', 'Persönlich', 'Angebot') then x->>'saeule' end,
    case when x->>'autopilot' ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'autopilot')::date end,
    case when x->>'geplant' ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'geplant')::date end)
  returning id into neu;
  return neu;
end $$;
revoke all on function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb, jsonb) to authenticated;

-- 2. Ideen-Box: eigene Ideen, nur solange man zur Firma gehört, höchstens 200 pro Person und Firma.
create table public.ideen (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  firma_id uuid not null references public.firmen (id) on delete cascade,
  text text not null check (length(btrim(text)) between 1 and 500),
  erstellt timestamptz not null default now(),
  verwendet date
);
create index ideen_user on public.ideen (user_id, erstellt desc);
alter table public.ideen enable row level security;
create policy ideen_selbst on public.ideen for all to authenticated
  using (user_id = auth.uid() and firma_id = public.meine_firma()) with check (user_id = auth.uid() and firma_id = public.meine_firma());
grant select, delete on public.ideen to authenticated;
grant insert (firma_id, text) on public.ideen to authenticated;
grant update (verwendet) on public.ideen to authenticated;

create function public.ideen_grenze() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.ideen i where i.user_id = new.user_id and i.firma_id = new.firma_id) >= 200 then
    raise exception 'Höchstens 200 Ideen';
  end if;
  return new;
end $$;
revoke all on function public.ideen_grenze() from public, anon, authenticated;
create trigger ideen_grenze before insert on public.ideen for each row execute function public.ideen_grenze();

-- Wer aus einer Firma entfernt wird, dessen Ideen in dieser Firma verschwinden mit, wie die Entwürfe
create or replace function public.mitglied_entfernt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.entwuerfe where user_id = old.user_id and firma_id = old.firma_id;
  delete from public.ideen where user_id = old.user_id and firma_id = old.firma_id;
  return old;
end $$;
revoke all on function public.mitglied_entfernt() from public, anon, authenticated;
