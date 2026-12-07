-- Het oud papier-schema importeren (bestuur, 7-12-2026): het bestuur houdt een Excel-lijst bij met per datum wie er aan de beurt is ("Ophalen oud papier"). Die lijst gaat er in één keer in,
-- in plaats van dat de namen met de hand bij elke datum worden ingevuld.
--
-- De app leest het bestand in de browser (een kolom per datum, een rij per persoon, een x waar iemand aan de beurt is) en geeft de regels {datum, voornaam, achternaam} aan deze functie.
--   * per datum zoekt de functie de oud-papieractiviteit; ontbreekt die, dan maakt ze er een als concept (zoals oud_papier_aanmaken: tijden, locatie en doelgroep van het voorbeeld);
--   * een naam wordt gezocht bij de leden (hoofdletters, spaties en een tussenvoegsel in een andere schrijfwijze maken niet uit); een naam zonder lid wordt een externe helper, één keer per naam;
--   * de plek heet "oud papier ophalen": een lege plek van die rol wordt gevuld, anders komt er een plek bij; staat iemand al bij die activiteit, dan wordt hij overgeslagen;
--   * datums die al voorbij zijn, worden overgeslagen en gemeld;
--   * met p_proef (standaard) schrijft de functie niets en geeft per regel de uitkomst; zonder is het alles of niets, en een regel met een fout houdt alles tegen;
--   * alleen een beheerder met een recente code (geen_admin); één logregel per activiteit.

-- Een lid of externe helper zoeken op naam: de schrijfwijze mag verschillen in hoofdletters en spaties. Een lid gaat voor een externe helper.
create function intern.persoon_zoeken(p_voornaam text, p_achternaam text) returns uuid
language sql stable
set search_path = ''
as $$
  select l.id
    from public.leden l
   where l.actief and l.type in ('lid', 'extern') and not l.alleen_beheer
     and lower(regexp_replace(btrim(l.voornaam), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_voornaam), '\s+', ' ', 'g'))
     and lower(regexp_replace(btrim(l.achternaam), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(p_achternaam), '\s+', ' ', 'g'))
   order by (l.type = 'lid') desc, l.aangemaakt
   limit 1
$$;

-- De oud-papieractiviteit op een dag: de bestaande, of een nieuw concept met de gegevens van het voorbeeld (de dichtstbijzijnde volledig ingevulde oud-papierdag op dezelfde weekdag).
create function intern.oud_papier_dag(p_dag date) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_voorbeeld public.activiteiten%rowtype;
  v_weekdag int := extract(isodow from p_dag)::int;
begin
  select a.id into v_id from public.activiteiten a
   where a.type = 'oud_papier' and a.datum = p_dag and a.status <> 'geannuleerd' order by a.aangemaakt limit 1;
  if v_id is not null then
    return v_id;
  end if;

  select * into v_voorbeeld
    from public.activiteiten
   where type = 'oud_papier' and status <> 'geannuleerd' and starttijd is not null and locatie is not null
     and extract(isodow from datum)::int = v_weekdag
   order by (datum > p_dag), abs(datum - p_dag)
   limit 1;

  insert into public.activiteiten (naam, datum, verzameltijd, starttijd, eindtijd, locatie, type, status)
  values ('Oud papier', p_dag, v_voorbeeld.verzameltijd, v_voorbeeld.starttijd, v_voorbeeld.eindtijd, v_voorbeeld.locatie, 'oud_papier', 'concept')
  returning id into v_id;
  insert into public.rol_slots (activiteit_id, rol_type, volgorde) values (v_id, 'eindverantwoordelijke', 0);
  if v_voorbeeld.id is not null then
    insert into public.activiteit_groep (activiteit_id, groep_id) select v_id, groep_id from public.activiteit_groep where activiteit_id = v_voorbeeld.id;
  end if;
  insert into public.oud_papier_aangemaakt (datum) values (p_dag) on conflict do nothing;
  insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
  values (intern.huidig_lid(), 'activiteit_aangemaakt', 'activiteiten', v_id,
          format('Oud papier (%s) aangemaakt als concept, uit het oud papier-schema', to_char(p_dag, 'DD-MM-YYYY')));
  return v_id;
end
$$;

create function public.oud_papier_schema_importeren(p_regels jsonb, p_proef boolean default true) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  c_max constant int := 500;
  v_vandaag date := intern.vandaag(now());
  v_regel jsonb;
  v_nr int := 0;
  v_regelnr int;
  v_datum date;
  v_voornaam text;
  v_achternaam text;
  v_lid uuid;
  v_act uuid;
  v_status text;
  v_uitkomsten jsonb := '[]'::jsonb;
  v_gezien text[] := '{}';
  v_sleutel text;
  v_toe int := 0;
  v_over int := 0;
  v_fout int := 0;
  v_nieuwe_dagen date[] := '{}';
  v_nieuw_extern text[] := '{}';
  v_slot uuid;
  v_aantal_per_dag jsonb := '{}'::jsonb;
  v_dag date;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  perform pg_advisory_xact_lock(hashtext('leden'));
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

  if p_regels is null or jsonb_typeof(p_regels) <> 'array' then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'regels'));
  end if;
  if jsonb_array_length(p_regels) = 0 then
    perform intern.fout('veld_ontbreekt', jsonb_build_object('velden', jsonb_build_array('regels')));
  end if;
  if jsonb_array_length(p_regels) > c_max then
    perform intern.fout('te_veel_regels', jsonb_build_object('max', c_max));
  end if;

  -- Eerst alles beoordelen (ook zonder proef): zo houdt één fout alles tegen voordat er iets is geschreven.
  for v_regel in select * from jsonb_array_elements(p_regels) loop
    v_nr := v_nr + 1;
    v_status := null;
    v_regelnr := coalesce(nullif(v_regel ->> 'regel', '')::int, v_nr);
    v_voornaam := btrim(coalesce(v_regel ->> 'voornaam', ''));
    v_achternaam := btrim(coalesce(v_regel ->> 'achternaam', ''));
    begin
      v_datum := (v_regel ->> 'datum')::date;
    exception when others then
      v_datum := null;
    end;

    if v_datum is null or v_voornaam = '' or v_achternaam = '' or length(v_voornaam) > 100 or length(v_achternaam) > 100 then
      v_status := 'fout';
    elsif v_datum < v_vandaag then
      v_status := 'verleden';
    else
      v_sleutel := v_datum::text || '|' || lower(v_voornaam) || '|' || lower(v_achternaam);
      if v_sleutel = any (v_gezien) then
        v_status := 'dubbel';
      else
        v_gezien := array_append(v_gezien, v_sleutel);
        v_lid := intern.persoon_zoeken(v_voornaam, v_achternaam);
        v_act := (select a.id from public.activiteiten a where a.type = 'oud_papier' and a.datum = v_datum and a.status <> 'geannuleerd' order by a.aangemaakt limit 1);
        if v_lid is not null and v_act is not null and exists (select 1 from public.rol_slots s where s.activiteit_id = v_act and s.bezetter_id = v_lid) then
          v_status := 'al_ingedeeld';
        elsif v_lid is null then
          v_status := 'nieuwe_helper';
        else
          v_status := 'toevoegen';
        end if;
      end if;
    end if;

    if v_status in ('toevoegen', 'nieuwe_helper') then
      v_toe := v_toe + 1;
    elsif v_status = 'fout' then
      v_fout := v_fout + 1;
    else
      v_over := v_over + 1;
    end if;
    v_uitkomsten := v_uitkomsten || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'regel', v_regelnr, 'status', v_status, 'datum', v_datum, 'voornaam', v_voornaam, 'achternaam', v_achternaam)));
  end loop;

  if not p_proef then
    if v_fout > 0 then
      perform intern.fout('import_fout', jsonb_build_object('regel', (select (r ->> 'regel')::int from jsonb_array_elements(v_uitkomsten) r where r ->> 'status' = 'fout' limit 1)));
    end if;

    -- Schrijven: per datum (oplopend) de activiteit, dan de namen. Een externe helper wordt één keer per naam gemaakt.
    for v_dag in select distinct (r ->> 'datum')::date from jsonb_array_elements(v_uitkomsten) r where r ->> 'status' in ('toevoegen', 'nieuwe_helper') order by 1 loop
      v_act := intern.oud_papier_dag(v_dag);
      perform 1 from public.activiteiten where id = v_act for update;
      for v_regel in select r from jsonb_array_elements(v_uitkomsten) r where (r ->> 'datum')::date = v_dag and r ->> 'status' in ('toevoegen', 'nieuwe_helper') order by (r ->> 'regel')::int loop
        v_lid := intern.persoon_zoeken(v_regel ->> 'voornaam', v_regel ->> 'achternaam');
        if v_lid is null then
          insert into public.leden (voornaam, achternaam, type) values (v_regel ->> 'voornaam', v_regel ->> 'achternaam', 'extern') returning id into v_lid;
        end if;
        if exists (select 1 from public.rol_slots s where s.activiteit_id = v_act and s.bezetter_id = v_lid) then
          continue;
        end if;
        select s.id into v_slot from public.rol_slots s
         where s.activiteit_id = v_act and s.rol_type = 'oud_papier_ophalen' and s.bezetter_id is null order by s.volgorde limit 1 for update;
        if v_slot is not null then
          update public.rol_slots set bezetter_id = v_lid where id = v_slot;
        else
          insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde)
          values (v_act, 'oud_papier_ophalen', v_lid, (select coalesce(max(volgorde), 0) + 1 from public.rol_slots where activiteit_id = v_act));
        end if;
        v_aantal_per_dag := jsonb_set(v_aantal_per_dag, array[v_dag::text], to_jsonb(coalesce((v_aantal_per_dag ->> v_dag::text)::int, 0) + 1));
      end loop;
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'oud_papier_schema', 'activiteiten', v_act,
              format('%s uit het oud papier-schema ingedeeld bij Oud papier (%s)', coalesce(v_aantal_per_dag ->> v_dag::text, '0'), to_char(v_dag, 'DD-MM-YYYY')));
    end loop;
  end if;

  return jsonb_build_object('regels', v_uitkomsten, 'toevoegen', v_toe, 'overgeslagen', v_over, 'fouten', v_fout, 'proef', p_proef);
end
$$;

revoke all on function intern.persoon_zoeken(text, text) from public, anon, authenticated;
revoke all on function intern.oud_papier_dag(date) from public, anon, authenticated;
revoke all on function public.oud_papier_schema_importeren(jsonb, boolean) from public, anon;
grant execute on function public.oud_papier_schema_importeren(jsonb, boolean) to authenticated;
