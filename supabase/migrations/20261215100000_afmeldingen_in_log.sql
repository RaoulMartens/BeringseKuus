-- Afmeldingen in het wijzigingenlog (wens van de opdrachtgever, 15-12-2026): een eigen kopje "Afmeldingen" bij Wijzigingen, zodat het bestuur
-- snel ziet wie zich af- of terugmeldde, en of het lid dat zelf deed of het bestuur.
--
--   * wijzigingen_lezen kent de soort 'afmeldingen'; "Alles" blijft zonder afmeldingen (R42). De regel wordt leesbaar: activiteit met datum,
--     en bij het bestuur ook het lid. De reden staat er niet in (Bouwbesluiten 4.6), die blijft bij de activiteit.
--   * afmelding_zetten schrijft voortaan ook het lid in de regel: na het weghalen van een afmelding is de rij weg en anders niet meer te
--     weten om wie het ging.

create or replace function public.afmelding_zetten(p_activiteit_id uuid, p_lid_id uuid, p_afgemeld boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status text;
  v_afmelding uuid;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  -- Dezelfde rij-lock als meld_af en activiteit_opslaan: geen indeling en afmelding tegelijk.
  select status into v_status from public.activiteiten where id = p_activiteit_id for update;
  if v_status is null then
    perform intern.fout('geen_bezetter');
  end if;
  if v_status <> 'gepubliceerd' then
    perform intern.fout('activiteit_niet_open');
  end if;
  if not exists (select 1 from public.leden where id = p_lid_id and type = 'lid' and actief and not alleen_beheer) then
    perform intern.fout('lid_onbekend');
  end if;

  if coalesce(p_afgemeld, false) then
    if exists (select 1 from public.rol_slots where activiteit_id = p_activiteit_id and bezetter_id = p_lid_id) then
      perform intern.fout('heeft_plek');
    end if;
    insert into public.afmeldingen (activiteit_id, lid_id) values (p_activiteit_id, p_lid_id)
    on conflict (activiteit_id, lid_id) do nothing
    returning id into v_afmelding;
    if v_afmelding is not null then
      delete from public.aanwezigheid where activiteit_id = p_activiteit_id and lid_id = p_lid_id;
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'afgemeld', 'afmeldingen', v_afmelding,
              format('afmelding gezet door het bestuur voor activiteit %s lid %s', p_activiteit_id, p_lid_id));
    end if;
  else
    delete from public.afmeldingen where activiteit_id = p_activiteit_id and lid_id = p_lid_id
    returning id into v_afmelding;
    if v_afmelding is not null then
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'afmelding_ingetrokken', 'afmeldingen', v_afmelding,
              format('afmelding weggehaald door het bestuur voor activiteit %s lid %s', p_activiteit_id, p_lid_id));
    end if;
  end if;
end
$$;


create or replace function public.wijzigingen_lezen(p_soort text default 'alles', p_voor_id bigint default null, p_aantal int default 50)
returns table (id bigint, moment timestamptz, door text, omschrijving text, doel_soort text, doel_id uuid)
language plpgsql security definer
set search_path = ''
as $$
declare
  v_aantal int := greatest(least(coalesce(p_aantal, 50), 100), 1);
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  if p_soort is null or p_soort not in ('alles', 'diensten', 'activiteiten', 'leden', 'beheer', 'afmeldingen') then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'soort'));
  end if;

  return query
  with gekozen as (
    select w.*
      from public.wijzigingen_log w
     where (p_voor_id is null or w.id < p_voor_id)
       and case p_soort
             -- "Alles" blijft zonder afmeldingen (R42): het zijn er veel en ze verdringen de rest. Ze staan onder hun eigen kopje.
             when 'alles' then w.actie not in ('afgemeld', 'afmelding_ingetrokken')
             when 'afmeldingen' then w.actie in ('afgemeld', 'afmelding_ingetrokken')
             when 'diensten' then w.actie in ('plek_toegewezen', 'plek_leeggemaakt', 'plek_toegevoegd', 'plek_weggehaald',
                                              'helper_toegevoegd', 'dienst_geruild', 'dienst_overgenomen', 'bak_gewijzigd')
             when 'activiteiten' then w.actie in ('activiteit_aangemaakt', 'activiteit_gewijzigd', 'doelgroep_gewijzigd',
                                                  'activiteit_gepubliceerd', 'concept_verwijderd', 'activiteit_verwijderd')
             when 'leden' then w.actie like 'lid\_%' or w.actie in ('uitnodiging_gestuurd', 'adres_gecorrigeren', 'herinnering_gestuurd')
             else w.actie like 'beheer%'
           end
     order by w.id desc
     limit v_aantal + 1
  )
  select g.id,
         g.moment,
         coalesce(d.voornaam || ' ' || d.achternaam, 'Het systeem'),
         -- Een overdracht noemt alleen id's: de activiteit en de twee leden worden namen.
         coalesce(
           (select format('Dienst bij %s (%s) overgedragen van %s aan %s', a.naam, to_char(a.datum, 'DD-MM-YYYY'),
                          coalesce(l1.voornaam || ' ' || l1.achternaam, 'een lid'), coalesce(l2.voornaam || ' ' || l2.achternaam, 'een lid'))
              from regexp_match(g.omschrijving, 'activiteit ([0-9a-f-]{36}) overgedragen van lid ([0-9a-f-]{36}) aan lid ([0-9a-f-]{36})') m
              join public.activiteiten a on a.id = m[1]::uuid
              left join public.leden l1 on l1.id = m[2]::uuid
              left join public.leden l2 on l2.id = m[3]::uuid
             where g.actie = 'dienst_geruild'),
           -- Een afmelding noemt alleen id's: de activiteit wordt een naam met datum. Zette het bestuur hem, dan ook het lid (sinds deze migratie
           -- in de regel zelf; bij een oudere regel uit de afmelding als die er nog is). Geen reden: die blijft bij de activiteit (Bouwbesluiten 4.6).
           (select case
                     when g.omschrijving like 'afmelding gezet door het bestuur%' then format('%s afgemeld voor %s', af.lidnaam, af.act)
                     when g.omschrijving like 'afmelding weggehaald door het bestuur%' then format('Afmelding van %s voor %s weggehaald', af.lidnaam, af.act)
                     when g.actie = 'afgemeld' then format('Afgemeld voor %s', af.act)
                     else format('Afmelding voor %s ingetrokken', af.act)
                   end
              from (select format('%s (%s)', a.naam, to_char(a.datum, 'DD-MM-YYYY')) as act,
                           coalesce((select l.voornaam || ' ' || l.achternaam from public.leden l
                                      where l.id = coalesce((regexp_match(g.omschrijving, ' lid ([0-9a-f-]{36})'))[1]::uuid,
                                                            (select x.lid_id from public.afmeldingen x where x.id = g.rij_id))),
                                    'een lid') as lidnaam
                      from public.activiteiten a
                     where a.id = (regexp_match(g.omschrijving, 'activiteit ([0-9a-f-]{36})'))[1]::uuid) af
             where g.tabel = 'afmeldingen'),
           g.omschrijving),
         -- Een afmelding opent de afmeldingen van die activiteit, waar het bestuur ze kan bijwerken.
         case when ac.id is not null and g.tabel = 'afmeldingen' then 'afmeldingen'
              when ac.id is not null then 'activiteit' when li.id is not null then 'lid' end,
         coalesce(ac.id, li.id)
    from gekozen g
    left join public.leden d on d.id = g.door_lid_id
    left join public.activiteiten ac
           on ac.id = case g.tabel when 'activiteiten' then g.rij_id
                                   when 'rol_slots' then (select s.activiteit_id from public.rol_slots s where s.id = g.rij_id)
                                   when 'afmeldingen' then (regexp_match(g.omschrijving, 'activiteit ([0-9a-f-]{36})'))[1]::uuid end
    left join public.leden li on li.id = g.rij_id and g.tabel = 'leden' and li.type = 'lid' and not li.alleen_beheer
   order by g.id desc;
end
$$;
