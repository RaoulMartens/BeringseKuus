-- Het scherm "Zet in je agenda" volgens het ontwerp (UC-008, docs/visueel agenda en agenda-gekoppeld): de keuze toont per optie hoeveel
-- activiteiten er komen ("9 komende", "3 komende"), en het gekoppelde scherm toont wat er in de agenda staat. Daarvoor onthoudt de feed
-- welke keuze de agenda-app ophaalt (alles of alleen diensten); het token bepaalt niet wat erin staat, de link wel (?wat=diensten).

alter table public.agenda_koppelingen add column alleen_diensten boolean;
comment on column public.agenda_koppelingen.alleen_diensten is
  'Wat de agenda-app het laatst ophaalde: true = alleen diensten, false = alles, null = nog nooit opgehaald.';

/** Hoeveel komende activiteiten de feed van dit lid bevat (zelfde voorwaarden als agenda_feed, vanaf vandaag). */
create function intern.agenda_aantal(p_lid uuid, p_alleen_diensten boolean) returns int
language sql stable security definer
set search_path = ''
as $$
  select count(*)::int
    from public.activiteiten a
   where a.status = 'gepubliceerd'
     and a.datum >= (now() at time zone 'Europe/Amsterdam')::date
     and intern.lid_mag_zien(a.id, p_lid)
     and not exists (select 1 from public.afmeldingen af where af.activiteit_id = a.id and af.lid_id = p_lid)
     and (not p_alleen_diensten
          or exists (select 1 from public.rol_slots s
                      where s.activiteit_id = a.id and s.bezetter_id = p_lid and s.rol_type <> 'bak'))
$$;
revoke all on function intern.agenda_aantal(uuid, boolean) from public, anon, authenticated;

create or replace function public.agenda_koppeling() returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lid uuid := intern.huidig_lid();
  v_rij public.agenda_koppelingen%rowtype;
begin
  if v_lid is null then
    perform intern.fout('geen_lid');
  end if;
  insert into public.agenda_koppelingen (lid_id, token) values (v_lid, intern.nieuw_agenda_token())
  on conflict (lid_id) do nothing;
  select * into v_rij from public.agenda_koppelingen where lid_id = v_lid;
  return jsonb_build_object(
    'token', v_rij.token,
    'laatst_opgehaald', v_rij.laatst_opgehaald,
    'alleen_diensten', v_rij.alleen_diensten,
    'aantal_alles', intern.agenda_aantal(v_lid, false),
    'aantal_diensten', intern.agenda_aantal(v_lid, true));
end
$$;

create or replace function public.agenda_token_vernieuwen() returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lid uuid := intern.huidig_lid();
  v_rij public.agenda_koppelingen%rowtype;
begin
  if v_lid is null then
    perform intern.fout('geen_lid');
  end if;
  insert into public.agenda_koppelingen (lid_id, token) values (v_lid, intern.nieuw_agenda_token())
  on conflict (lid_id) do update
    set token = excluded.token, versie = public.agenda_koppelingen.versie + 1, laatst_opgehaald = null, alleen_diensten = null
  returning * into v_rij;
  return jsonb_build_object('token', v_rij.token, 'laatst_opgehaald', v_rij.laatst_opgehaald);
end
$$;

-- Alleen de regel die vastlegt wat er is opgehaald verandert; de rest is gelijk aan 20261209120000.
create or replace function public.agenda_feed(p_token text, p_alleen_diensten boolean default false) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lid uuid;
  v_vandaag date := (now() at time zone 'Europe/Amsterdam')::date;
  v_items jsonb;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32,128}$' then
    return jsonb_build_object('gevonden', false);
  end if;
  select k.lid_id into v_lid
    from public.agenda_koppelingen k
    join public.leden l on l.id = k.lid_id
   where k.token = p_token and l.actief;
  if v_lid is null then
    return jsonb_build_object('gevonden', false);
  end if;

  update public.agenda_koppelingen
     set laatst_opgehaald = now(), alleen_diensten = coalesce(p_alleen_diensten, false)
   where lid_id = v_lid;

  select coalesce(jsonb_agg(item order by item ->> 'begin', item ->> 'naam'), '[]'::jsonb) into v_items
    from (
      select jsonb_build_object(
               'id', a.id,
               'naam', a.naam,
               'begin', to_char(intern.activiteit_begin(a.datum, coalesce(a.verzameltijd, a.starttijd))
                                  at time zone 'Europe/Amsterdam', 'YYYY-MM-DD"T"HH24:MI'),
               'einde', to_char(a.eindigt_om at time zone 'Europe/Amsterdam', 'YYYY-MM-DD"T"HH24:MI'),
               'verzameltijd', to_char(a.verzameltijd, 'HH24:MI'),
               'starttijd', to_char(a.starttijd, 'HH24:MI'),
               'bus_vertrektijd', to_char(a.bus_vertrektijd, 'HH24:MI'),
               'bus_locatie', a.bus_locatie,
               'locatie', a.locatie,
               'notitie', a.notitie,
               'versie', a.versie,
               'bijgewerkt', a.bijgewerkt,
               'rollen', coalesce((select jsonb_agg(r.naam order by r.volgorde)
                                     from public.rol_slots s join public.roltypen r on r.code = s.rol_type
                                    where s.activiteit_id = a.id and s.bezetter_id = v_lid and s.rol_type <> 'bak'), '[]'::jsonb)
             ) as item
        from public.activiteiten a
       where a.status = 'gepubliceerd'
         and a.datum >= v_vandaag - 14
         and intern.lid_mag_zien(a.id, v_lid)
         and not exists (select 1 from public.afmeldingen af where af.activiteit_id = a.id and af.lid_id = v_lid)
         and (not coalesce(p_alleen_diensten, false)
              or exists (select 1 from public.rol_slots s
                          where s.activiteit_id = a.id and s.bezetter_id = v_lid and s.rol_type <> 'bak'))
    ) rijen;

  return jsonb_build_object('gevonden', true, 'activiteiten', v_items);
end
$$;
