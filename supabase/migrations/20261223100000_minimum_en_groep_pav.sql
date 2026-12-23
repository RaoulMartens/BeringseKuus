-- Twee wensen van de opdrachtgever (23-12-2026):
--
-- 1. "Minimaal aanwezig" geldt alleen voor de Raad van Elf (20261208120000). Bij een activiteit voor alleen het bestuur (bijvoorbeeld de
--    verkoop van donateurskaarten) vroeg het systeem toch een minimum van de Raad: het beheeroverzicht meldde "Te weinig" en een raadslid
--    dat ook in het bestuur zit kon zich na de deadline niet afmelden. Nu geldt het minimum alleen als de Raad tot de doelgroep hoort:
--    "Iedereen" (geen groepen) of een doelgroep met een groep met bezettingsregels. Anders geeft intern.aantal_aanwezigen_raad null,
--    zodat de controle in meld_af en dienst_overnemen (`v_raad - 1 < min`) niet meer afgaat, en toont het beheeroverzicht geen minimum.
--    Dat het formulier 0 accepteert (= geen minimum) regelt het scherm: 0 wordt daar leeg.
--
-- 2. Een groep "Prins, adjudant en vorst", zodat een activiteit alleen voor hen kan zijn. Wie erin zit, zet de beheerder op de pagina
--    van het lid.

create or replace function intern.aantal_aanwezigen_raad(p_activiteit uuid) returns int
language sql stable security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.activiteit_groep ag where ag.activiteit_id = p_activiteit)
         and not exists (
           select 1
             from public.activiteit_groep ag
             join public.groepen g on g.id = ag.groep_id
            where ag.activiteit_id = p_activiteit and g.bezettingsregels
         )
      then null
    else (
      select count(*)::int
        from public.leden l
       where l.actief and l.type = 'lid' and not l.alleen_beheer
         and intern.in_bezettingsgroep(l.id)
         and (
           not exists (select 1 from public.activiteit_groep ag where ag.activiteit_id = p_activiteit)
           or exists (
             select 1
               from public.activiteit_groep ag
               join public.lid_groep lg on lg.groep_id = ag.groep_id
              where ag.activiteit_id = p_activiteit and lg.lid_id = l.id
           )
         )
         and not exists (select 1 from public.afmeldingen af where af.activiteit_id = p_activiteit and af.lid_id = l.id)
    )
  end
$$;

revoke all on function intern.aantal_aanwezigen_raad(uuid) from public, anon, authenticated;

create or replace function public.beheeroverzicht() returns table (
  activiteit_id uuid,
  naam text,
  datum date,
  status text,
  starttijd_ontbreekt boolean,
  eindtijd_ontbreekt boolean,
  locatie_ontbreekt boolean,
  eindverantwoordelijke_ontbreekt boolean,
  lege_plekken int,
  lege_plekken_per_rol jsonb,
  aanwezigen int,
  aanwezigen_raad int,
  min_aanwezigen int,
  alleen_groepen boolean
)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

  return query
  select a.id,
         a.naam,
         a.datum,
         a.status,
         a.starttijd is null and not a.geen_vaste_tijd,
         a.eindtijd is null and a.type <> 'oud_papier' and not a.geen_vaste_tijd,
         a.locatie is null,
         a.type <> 'oud_papier' and exists (select 1 from public.rol_slots s
                  where s.activiteit_id = a.id and s.rol_type = 'eindverantwoordelijke' and s.bezetter_id is null),
         (select count(*)::int from public.rol_slots s
           where s.activiteit_id = a.id and s.bezetter_id is null and s.rol_type <> 'bak'
             and not (a.type = 'oud_papier' and s.rol_type = 'eindverantwoordelijke')),
         coalesce((select jsonb_object_agg(r.rol_type, r.aantal)
                     from (select s.rol_type, count(*)::int as aantal
                             from public.rol_slots s
                            where s.activiteit_id = a.id and s.bezetter_id is null and s.rol_type <> 'bak'
                              and not (a.type = 'oud_papier' and s.rol_type = 'eindverantwoordelijke')
                            group by s.rol_type) r), '{}'::jsonb),
         intern.aantal_aanwezigen(a.id),
         coalesce(r.raad, 0),
         case when r.raad is null then null else a.min_aanwezigen end,
         exists (select 1 from public.activiteit_groep ag where ag.activiteit_id = a.id)
    from public.activiteiten a
    cross join lateral (select intern.aantal_aanwezigen_raad(a.id) as raad) r
   where a.eindigt_om > now() and a.status <> 'geannuleerd'
   order by a.begint_om, a.naam;
end
$$;

revoke all on function public.beheeroverzicht() from public, anon;
grant execute on function public.beheeroverzicht() to authenticated;

-- De nieuwe groep vóór "Overige leden", die als laatste blijft.
update public.groepen set volgorde = 6 where naam = 'Overige leden';
insert into public.groepen (vereniging_id, naam, volgorde)
select v.id, 'Prins, adjudant en vorst', 5
  from public.verenigingen v
 where not exists (select 1 from public.groepen g where g.vereniging_id = v.id and g.naam = 'Prins, adjudant en vorst');
