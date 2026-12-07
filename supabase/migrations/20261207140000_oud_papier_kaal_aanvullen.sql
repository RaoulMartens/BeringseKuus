-- Oud papier aanvullen, tweede stap (bestuur, 7-12-2026): concepten die kaal zijn aangemaakt (de nachtelijke taak had toen nog geen dag met tijd en locatie als voorbeeld) krijgen alsnog de gegevens van de
-- dichtstbijzijnde oud-papierdag met starttijd en locatie op dezelfde weekdag: verzameltijd, starttijd, eindtijd, locatie, doelgroep, eindverantwoordelijke (als die nog actief lid is) en de lege plekken. Wat al is ingevuld, blijft staan.
-- Daarnaast zet oud_papier_standaard_zetten de starttijd en locatie uit de kop van het Excel-rooster ('Aanvang 9.00 uur bij Kesselke') bij elk komend concept dat die nog mist.
-- Daarna vult oud_papier_aanvullen de lege plekken met namen. De proef doet dezelfde stappen en draait ze daarna terug, zodat het voorstel precies klopt met wat "Aanvullen" doet.

create function intern.oud_papier_gegevens_overnemen(p_act uuid) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_a public.activiteiten%rowtype;
  v_v public.activiteiten%rowtype;
  v_n int;
  v_gewijzigd int := 0;
begin
  select * into v_a from public.activiteiten where id = p_act and type = 'oud_papier' and status = 'concept';
  if not found then
    return false;
  end if;

  select * into v_v
    from public.activiteiten
   where type = 'oud_papier' and status <> 'geannuleerd' and id <> p_act
     and starttijd is not null and locatie is not null
     and extract(isodow from datum) = extract(isodow from v_a.datum)
   order by (datum > v_a.datum), abs(datum - v_a.datum)
   limit 1;
  if not found then
    return false;
  end if;

  update public.activiteiten
     set verzameltijd = coalesce(verzameltijd, v_v.verzameltijd),
         starttijd = coalesce(starttijd, v_v.starttijd),
         eindtijd = coalesce(eindtijd, v_v.eindtijd),
         locatie = coalesce(locatie, v_v.locatie)
   where id = p_act
     and ((verzameltijd is null and v_v.verzameltijd is not null) or (starttijd is null and v_v.starttijd is not null)
          or (eindtijd is null and v_v.eindtijd is not null) or (locatie is null and v_v.locatie is not null));
  get diagnostics v_n = row_count;
  v_gewijzigd := v_gewijzigd + v_n;

  if not exists (select 1 from public.activiteit_groep where activiteit_id = p_act) then
    insert into public.activiteit_groep (activiteit_id, groep_id)
    select p_act, groep_id from public.activiteit_groep where activiteit_id = v_v.id;
    get diagnostics v_n = row_count;
    v_gewijzigd := v_gewijzigd + v_n;
  end if;

  update public.rol_slots s
     set bezetter_id = (select x.bezetter_id
                          from public.rol_slots x join public.leden l on l.id = x.bezetter_id
                         where x.activiteit_id = v_v.id and x.rol_type = 'eindverantwoordelijke'
                           and l.actief and l.type = 'lid' and not l.alleen_beheer
                         limit 1)
   where s.activiteit_id = p_act and s.rol_type = 'eindverantwoordelijke' and s.bezetter_id is null
     and exists (select 1 from public.rol_slots x join public.leden l on l.id = x.bezetter_id
                  where x.activiteit_id = v_v.id and x.rol_type = 'eindverantwoordelijke' and l.actief and l.type = 'lid' and not l.alleen_beheer);
  get diagnostics v_n = row_count;
  v_gewijzigd := v_gewijzigd + v_n;

  -- Dezelfde plekken als het voorbeeld, leeg; alleen als er nog geen andere plekken zijn.
  if not exists (select 1 from public.rol_slots where activiteit_id = p_act and rol_type not in ('eindverantwoordelijke', 'bak')) then
    insert into public.rol_slots (activiteit_id, rol_type, volgorde)
    select p_act, x.rol_type, (row_number() over (order by x.volgorde, x.id))::int
      from public.rol_slots x
     where x.activiteit_id = v_v.id and x.rol_type not in ('eindverantwoordelijke', 'bak')
     order by x.volgorde, x.id
     limit 20;
    get diagnostics v_n = row_count;
    v_gewijzigd := v_gewijzigd + v_n;
  end if;

  if v_gewijzigd = 0 then
    return false;
  end if;
  insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
  values (intern.huidig_lid(), 'oud_papier_aanvullen', 'activiteiten', p_act,
          format('Gegevens (tijden, locatie, doelgroep, plekken) overgenomen bij Oud papier (%s)', to_char(v_a.datum, 'DD-MM-YYYY')));
  return true;
end
$$;

revoke all on function intern.oud_papier_gegevens_overnemen(uuid) from public, anon, authenticated;

drop function public.oud_papier_aanvullen(boolean);

create function public.oud_papier_aanvullen(p_proef boolean default true) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  -- Gelijk aan WERKDIENSTEN in src/lib/verdeling.ts.
  c_werk constant text[] := array['tapper', 'buffet', 'ober', 'bonnenkassa', 'fotograaf', 'drankhaler', 'opruimer', 'oud_papier_ophalen', 'werker'];
  v_vandaag date := intern.vandaag(now());
  r record;
  v_lid uuid;
  v_naam text;
  v_regels jsonb := '[]'::jsonb;
  v_leeg int := 0;
  v_kaal int := 0;
  v_gedaan int;
  v_perdag jsonb := '{}'::jsonb;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  perform pg_advisory_xact_lock(hashtext('oud_papier_aanvullen'));
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

  -- Alles wordt echt geschreven; bij een proef draait het blok aan het eind terug (de variabelen met het voorstel blijven).
  begin
    for r in
      select a.id from public.activiteiten a
       where a.type = 'oud_papier' and a.status = 'concept' and a.datum >= v_vandaag
       order by a.datum
    loop
      perform 1 from public.activiteiten where id = r.id for update;
      if intern.oud_papier_gegevens_overnemen(r.id) then
        v_kaal := v_kaal + 1;
      end if;
    end loop;

    for r in
      select s.id as slot_id, s.activiteit_id, a.datum, a.seizoen
        from public.rol_slots s
        join public.activiteiten a on a.id = s.activiteit_id
       where a.type = 'oud_papier' and a.status = 'concept' and a.datum >= v_vandaag
         and s.bezetter_id is null and s.rol_type in ('werker', 'oud_papier_ophalen')
       order by a.datum, s.volgorde
       limit 500
    loop
      v_lid := null;
      select l.id, l.voornaam || ' ' || l.achternaam into v_lid, v_naam
        from public.leden l
       where l.actief and l.type = 'lid' and not l.alleen_beheer
         -- de doelgroep (een concept is voor leden nog niet zichtbaar, dus intern.lid_mag_zien helpt hier niet): geen groep = iedereen, anders een lid van een van de groepen
         and (not exists (select 1 from public.activiteit_groep ag where ag.activiteit_id = r.activiteit_id)
              or exists (select 1 from public.activiteit_groep ag join public.lid_groep lg on lg.groep_id = ag.groep_id
                          where ag.activiteit_id = r.activiteit_id and lg.lid_id = l.id))
         and not exists (select 1 from public.rol_slots x where x.activiteit_id = r.activiteit_id and x.bezetter_id = l.id)
         and not exists (select 1 from public.rol_slots x join public.activiteiten b on b.id = x.activiteit_id
                          where x.bezetter_id = l.id and b.type = 'oud_papier' and b.status <> 'geannuleerd'
                            and b.id <> r.activiteit_id and abs(b.datum - r.datum) <= 1)
       order by (select count(*) from public.rol_slots x join public.activiteiten b on b.id = x.activiteit_id
                  where x.bezetter_id = l.id and x.rol_type = any (c_werk) and b.status in ('concept', 'gepubliceerd') and b.seizoen = r.seizoen),
                l.voornaam, l.achternaam
       limit 1;

      if v_lid is null then
        v_leeg := v_leeg + 1;
        continue;
      end if;

      perform 1 from public.activiteiten where id = r.activiteit_id for update;
      update public.rol_slots set bezetter_id = v_lid where id = r.slot_id and bezetter_id is null;
      get diagnostics v_gedaan = row_count;
      if v_gedaan = 0 then
        continue;
      end if;

      v_regels := v_regels || jsonb_build_array(jsonb_build_object('datum', r.datum, 'activiteit_id', r.activiteit_id, 'naam', v_naam));
      v_perdag := jsonb_set(v_perdag, array[r.activiteit_id::text], to_jsonb(coalesce((v_perdag ->> r.activiteit_id::text)::int, 0) + 1));
    end loop;

    for r in select k as act, v::int as n, a.datum
               from jsonb_each_text(v_perdag) as e(k, v) join public.activiteiten a on a.id = e.k::uuid
              order by a.datum loop
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'oud_papier_aanvullen', 'activiteiten', r.act::uuid,
              format('%s plekken automatisch aangevuld bij Oud papier (%s)', r.n, to_char(r.datum, 'DD-MM-YYYY')));
    end loop;

    if p_proef then
      raise exception 'oud_papier_aanvullen_proef';
    end if;
  exception when others then
    if not (p_proef and sqlerrm = 'oud_papier_aanvullen_proef') then
      raise;
    end if;
  end;

  return jsonb_build_object('proef', p_proef, 'aantal', jsonb_array_length(v_regels), 'zonder_lid', v_leeg, 'gegevens', v_kaal, 'regels', v_regels);
end
$$;

revoke all on function public.oud_papier_aanvullen(boolean) from public, anon;
grant execute on function public.oud_papier_aanvullen(boolean) to authenticated;

-- De starttijd en locatie uit de kop van het rooster ("Ophalen Oud papier Aanvang 9.00 uur bij Kesselke") bij elk komend oud-papierconcept dat die nog mist. Wat er al staat, blijft.
create function public.oud_papier_standaard_zetten(p_starttijd time default null, p_locatie text default null) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_vandaag date := intern.vandaag(now());
  v_locatie text := nullif(btrim(coalesce(p_locatie, '')), '');
  r record;
  v_aantal int := 0;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  if length(coalesce(v_locatie, '')) > 200 then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'locatie'));
  end if;
  perform pg_advisory_xact_lock(hashtext('oud_papier_aanvullen'));

  for r in
    select a.id, a.datum from public.activiteiten a
     where a.type = 'oud_papier' and a.status = 'concept' and a.datum >= v_vandaag
       and ((a.starttijd is null and p_starttijd is not null) or (a.locatie is null and v_locatie is not null))
     order by a.datum
  loop
    perform 1 from public.activiteiten where id = r.id for update;
    update public.activiteiten
       set starttijd = coalesce(starttijd, p_starttijd), locatie = coalesce(locatie, v_locatie)
     where id = r.id;
    insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
    values (intern.huidig_lid(), 'oud_papier_aanvullen', 'activiteiten', r.id,
            format('Starttijd en locatie ingevuld uit het oud papier-schema bij Oud papier (%s)', to_char(r.datum, 'DD-MM-YYYY')));
    v_aantal := v_aantal + 1;
  end loop;
  return v_aantal;
end
$$;

revoke all on function public.oud_papier_standaard_zetten(time, text) from public, anon;
grant execute on function public.oud_papier_standaard_zetten(time, text) to authenticated;
