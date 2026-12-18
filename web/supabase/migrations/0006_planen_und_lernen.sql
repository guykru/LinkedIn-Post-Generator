-- Kalender, Lernkurve, Serien, Angebote und Posts aus Notizen.
-- Selbst änderbar sind nur Termin, «gepostet» und das eingetragene Ergebnis. Serie, Angebot und Herkunft
-- setzt allein entwurf_speichern, so wie es der Server beim Erzeugen bestimmt.
alter table public.entwuerfe
  add column geplant date,
  add column gepostet boolean not null default false,
  add column ergebnis jsonb check (ergebnis is null or (jsonb_typeof(ergebnis) = 'object' and length(ergebnis::text) <= 500)),
  add column serie jsonb check (serie is null or (jsonb_typeof(serie) = 'object' and length(serie::text) <= 300)),
  add column angebot text check (angebot is null or length(angebot) <= 300),
  add column aus_notiz boolean not null default false;

grant update (geplant, gepostet, ergebnis) on public.entwuerfe to authenticated;

drop function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb);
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
  insert into public.entwuerfe (user_id, firma_id, titel, ton, varianten, pruefen, quelle, serie, angebot, aus_notiz)
  values (auth.uid(), b.firma_id, left(coalesce(p_titel, ''), 200), left(coalesce(p_ton, ''), 40), p_varianten, coalesce(p_pruefen, '[]'::jsonb), p_quelle,
    case when jsonb_typeof(x->'serie') = 'object' then x->'serie' end,
    left(nullif(x->>'angebot', ''), 300),
    coalesce((x->>'aus_notiz')::boolean, false))
  returning id into neu;
  return neu;
end $$;
revoke all on function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.entwurf_speichern(uuid, text, text, jsonb, jsonb, jsonb, jsonb) to authenticated;
