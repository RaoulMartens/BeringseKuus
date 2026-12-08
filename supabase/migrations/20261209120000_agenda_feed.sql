-- De agenda-feed (UC-008, BA-9, R24, bouwgids 4.7): een persoonlijk agenda-abonnement per lid, met een geheim token in de link.
--
-- Het token staat in een eigen tabel zonder leesrechten, niet in leden_prive (afwijking van Datamodel-fase-1): een beheerder leest elke
-- rij van leden_prive, en met het token van een ander lid zou hij diens agenda kunnen ophalen. Alleen de functies hieronder raken de
-- tabel aan. Het token staat er leesbaar in (Bouwbesluiten 5.4: niet gehasht), want het scherm toont de link opnieuw.
--
-- agenda_feed is de enige functie in public die anon mag uitvoeren: de agenda-app van de telefoon heeft geen sessie, het token is de
-- toegang. Ze geeft bij een onbekend token niets prijs (gevonden = false) en alleen wat het lid zelf mag zien (R22, R15): gepubliceerd,
-- in zijn doelgroep, niet afgemeld (R24). De app roept haar aan met POST, zodat het token niet in de logs van de API staat.

create table public.agenda_koppelingen (
  lid_id uuid primary key references public.leden (id) on delete cascade,
  token text not null unique check (token ~ '^[A-Za-z0-9_-]{32,128}$'),
  versie int not null default 1 check (versie >= 1),
  laatst_opgehaald timestamptz,
  aangemaakt timestamptz not null default now()
);
alter table public.agenda_koppelingen enable row level security;
-- Geen policies en geen grants: alleen de functies hieronder (security definer) lezen en schrijven.
-- Truncate slaat de triggers over; ook de beheersleutel mag de tabel niet leegmaken (zoals de andere tabellen).
revoke truncate on public.agenda_koppelingen from service_role;

-- 64 tekens uit twee willekeurige uuid's (gen_random_uuid gebruikt een cryptografische bron): 244 willekeurige bits.
create function intern.nieuw_agenda_token() returns text
language sql volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;
revoke all on function intern.nieuw_agenda_token() from public, anon, authenticated;

/** De koppeling van het ingelogde lid; maakt een token als hij er nog geen heeft. */
create function public.agenda_koppeling() returns jsonb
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
  return jsonb_build_object('token', v_rij.token, 'laatst_opgehaald', v_rij.laatst_opgehaald);
end
$$;

/** Een nieuwe link (AF-1, link uitgelekt): de oude werkt niet meer en "gekoppeld" begint opnieuw. */
create function public.agenda_token_vernieuwen() returns jsonb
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
    set token = excluded.token, versie = public.agenda_koppelingen.versie + 1, laatst_opgehaald = null
  returning * into v_rij;
  return jsonb_build_object('token', v_rij.token, 'laatst_opgehaald', v_rij.laatst_opgehaald);
end
$$;

/**
 * De feed van het lid met dit token: de gepubliceerde activiteiten die hij mag zien en waarvoor hij niet is afgemeld, vanaf twee weken
 * geleden. Met p_alleen_diensten alleen de activiteiten waar hij een plek heeft (niet de bak, zoals Mijn diensten). Legt vast wanneer de
 * feed is opgehaald, zodat het scherm pas dan "gekoppeld" zegt (UC-008 stap 6).
 */
create function public.agenda_feed(p_token text, p_alleen_diensten boolean default false) returns jsonb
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

  update public.agenda_koppelingen set laatst_opgehaald = now() where lid_id = v_lid;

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

revoke all on function public.agenda_koppeling(), public.agenda_token_vernieuwen(), public.agenda_feed(text, boolean)
  from public, anon, authenticated;
grant execute on function public.agenda_koppeling(), public.agenda_token_vernieuwen() to authenticated;
grant execute on function public.agenda_feed(text, boolean) to anon, authenticated;
