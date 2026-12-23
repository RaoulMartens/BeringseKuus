-- Herinnering voor oud papier (opdrachtgever, 23-12-2026): wie bij het ophalen van oud papier is ingedeeld, krijgt vijf dagen van
-- tevoren een mail met de dag, de verzameltijd en de plek. De taken-Worker verstuurt hem (taken/worker.ts), elke ochtend.
--
-- Veilig voor een platform dat al in gebruik is:
--  - De Worker doet niets tot de beheerder de schakelaar OUD_PAPIER_HERINNERING op "aan" zet (docs/bouw/Berichten.md).
--  - Elk lid krijgt per activiteit hooguit één herinnering: de primaire sleutel (activiteit, lid) legt dat vast vóór het
--    versturen. Een tweede run, een herhaling of een storing kan dus nooit een tweede mail geven; een mislukte mail wordt niet
--    opnieuw geprobeerd.
--  - Alleen gepubliceerde oud-papieracties precies vijf dagen vooruit (Nederlandse tijd), alleen wie er dan op een plek staat,
--    actief lid is, geen beheeraccount is en zich niet heeft afgemeld. Bij het aanzetten gaan er dus geen oude herinneringen uit.
--  - oud_papier_herinneringen_voorbeeld leest alleen: wie zou de herinnering krijgen, zonder iets vast te leggen.

create table public.oud_papier_herinneringen (
  vereniging_id uuid not null default 'b3a17e00-0000-4000-8000-000000000001' references public.verenigingen (id),
  activiteit_id uuid not null references public.activiteiten (id) on delete cascade,
  lid_id uuid not null references public.leden (id) on delete cascade,
  aangemaakt timestamptz not null default clock_timestamp(),
  -- bezig: vastgelegd en wordt verstuurd; verstuurd; mislukt (niet opnieuw: liever geen mail dan twee).
  status text not null default 'bezig' check (status in ('bezig', 'verstuurd', 'mislukt')),
  fout text,
  primary key (activiteit_id, lid_id)
);
create index oud_papier_herinneringen_lid on public.oud_papier_herinneringen (lid_id);
create index oud_papier_herinneringen_vereniging on public.oud_papier_herinneringen (vereniging_id);
alter table public.oud_papier_herinneringen enable row level security;
-- Geen beleid en geen rechten voor anon of authenticated: alleen service_role (de taken-Worker).
revoke truncate on public.oud_papier_herinneringen from service_role;

-- Wie de herinnering zou krijgen voor de oud-papieracties op vandaag + p_dagen (Nederlandse tijd). Leest alleen.
create function public.oud_papier_herinneringen_voorbeeld(p_dagen int default 5)
returns table (
  activiteit_id uuid,
  lid_id uuid,
  voornaam text,
  email text,
  datum date,
  tijd time,
  locatie text
)
language sql stable security definer
set search_path = ''
as $$
  select distinct on (a.id, l.id)
         a.id, l.id, l.voornaam, p.email, a.datum, coalesce(a.verzameltijd, a.starttijd), a.locatie
    from public.activiteiten a
    join public.rol_slots s on s.activiteit_id = a.id and s.bezetter_id is not null
    join public.leden l on l.id = s.bezetter_id
    join public.leden_prive p on p.lid_id = l.id
   where a.type = 'oud_papier'
     and a.status = 'gepubliceerd'
     and a.datum = (now() at time zone 'Europe/Amsterdam')::date + p_dagen
     and l.actief and l.type = 'lid' and not l.alleen_beheer
     and not exists (select 1 from public.afmeldingen af where af.activiteit_id = a.id and af.lid_id = l.id)
   order by a.id, l.id
$$;

-- Legt de herinneringen vast die nog niet bestonden en geeft alleen die terug: de Worker verstuurt precies deze. Wat al eerder is
-- vastgelegd (ook als het mislukte) komt nooit meer terug.
create function public.oud_papier_herinneringen_claimen(p_dagen int default 5)
returns table (
  activiteit_id uuid,
  lid_id uuid,
  voornaam text,
  email text,
  datum date,
  tijd time,
  locatie text
)
language plpgsql security definer
set search_path = ''
as $$
begin
  return query
  with nieuw as (
    insert into public.oud_papier_herinneringen (activiteit_id, lid_id)
    select v.activiteit_id, v.lid_id from public.oud_papier_herinneringen_voorbeeld(p_dagen) v
    on conflict do nothing
    returning oud_papier_herinneringen.activiteit_id, oud_papier_herinneringen.lid_id
  )
  select v.activiteit_id, v.lid_id, v.voornaam, v.email, v.datum, v.tijd, v.locatie
    from public.oud_papier_herinneringen_voorbeeld(p_dagen) v
    join nieuw n on n.activiteit_id = v.activiteit_id and n.lid_id = v.lid_id;
end
$$;

revoke all on function public.oud_papier_herinneringen_voorbeeld(int) from public, anon, authenticated;
revoke all on function public.oud_papier_herinneringen_claimen(int) from public, anon, authenticated;
grant execute on function public.oud_papier_herinneringen_voorbeeld(int) to service_role;
grant execute on function public.oud_papier_herinneringen_claimen(int) to service_role;
