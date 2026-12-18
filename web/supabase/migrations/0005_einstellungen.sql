-- Schreibvorgaben der Firma: Ton, Länge, Emojis, Hashtags, Schlusszeile, Sprache, verbotene Wörter und mehr.
-- Die App prüft jeden Wert beim Lesen. Es gelten die Regeln des Firmenprofils: Mitglieder lesen, Verwalter ändern.
alter table public.firmenprofile
  add column einstellungen jsonb not null default '{}'
  check (jsonb_typeof(einstellungen) = 'object' and length(einstellungen::text) <= 20000);
