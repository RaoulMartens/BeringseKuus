-- Oud papier: lege plekken zo veel mogelijk automatisch vullen (bestuur, 7-12-2026). Het systeem maakt de oud-papierdagen als concept aan zonder namen; het rooster uit Excel (oud_papier_schema_importeren)
-- vult de namen die daar in staan. Wat dan nog leeg is, vult deze functie aan met wie het minst aan de beurt is geweest.
--
--   * alleen concepten van vandaag of later, en alleen lege plekken van de rol oud papier ophalen (of werker, zoals de nachtelijke taak die uit een voorbeeld kopieert);
--   * per plek, op volgorde van datum: het lid met de minste werkdiensten dit seizoen (de teller van "Wie is aan de beurt?", ook wat in deze ronde al is gekozen), bij gelijk de volgorde van de naam;
--   * alleen leden uit de doelgroep van de activiteit, die niet al bij die activiteit staan en niet de dag ervoor of erna ook oud papier hebben (een vrijdag en zaterdag gaan niet naar dezelfde);
--   * geen externe helpers en geen beheeraccount; een plek zonder passend lid blijft leeg en wordt gemeld;
--   * met p_proef (standaard) schrijft de functie niets en geeft het voorstel; een gepubliceerde activiteit blijft ongemoeid (daar zou een wijziging een mail geven);
--   * alleen een beheerder met een recente code (geen_admin); één logregel per activiteit.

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
  v_gekozen_act uuid[] := '{}';
  v_gekozen_lid uuid[] := '{}';
  v_gekozen_dag date[] := '{}';
  v_gekozen_seizoen int[] := '{}';
  v_regels jsonb := '[]'::jsonb;
  v_leeg int := 0;
  v_gedaan int;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  perform pg_advisory_xact_lock(hashtext('oud_papier_aanvullen'));
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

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
       and not exists (select 1 from unnest(v_gekozen_lid, v_gekozen_dag) as g(lid, dag) where g.lid = l.id and abs(g.dag - r.datum) <= 1)
     order by (select count(*) from public.rol_slots x join public.activiteiten b on b.id = x.activiteit_id
                where x.bezetter_id = l.id and x.rol_type = any (c_werk) and b.status in ('concept', 'gepubliceerd') and b.seizoen = r.seizoen)
              + (select count(*) from unnest(v_gekozen_lid, v_gekozen_seizoen) as g(lid, sz) where g.lid = l.id and g.sz = r.seizoen),
              l.voornaam, l.achternaam
     limit 1;

    if v_lid is null then
      v_leeg := v_leeg + 1;
      continue;
    end if;

    if not p_proef then
      perform 1 from public.activiteiten where id = r.activiteit_id for update;
      update public.rol_slots set bezetter_id = v_lid where id = r.slot_id and bezetter_id is null;
      get diagnostics v_gedaan = row_count;
      if v_gedaan = 0 then
        continue;
      end if;
    end if;

    v_gekozen_act := array_append(v_gekozen_act, r.activiteit_id);
    v_gekozen_lid := array_append(v_gekozen_lid, v_lid);
    v_gekozen_dag := array_append(v_gekozen_dag, r.datum);
    v_gekozen_seizoen := array_append(v_gekozen_seizoen, r.seizoen);
    v_regels := v_regels || jsonb_build_array(jsonb_build_object('datum', r.datum, 'activiteit_id', r.activiteit_id, 'naam', v_naam));
  end loop;

  if not p_proef then
    for r in select g.act, g.dag, count(*) as n from unnest(v_gekozen_act, v_gekozen_dag) as g(act, dag) group by g.act, g.dag order by g.dag loop
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'oud_papier_aanvullen', 'activiteiten', r.act,
              format('%s plekken automatisch aangevuld bij Oud papier (%s)', r.n, to_char(r.dag, 'DD-MM-YYYY')));
    end loop;
  end if;

  return jsonb_build_object('proef', p_proef, 'aantal', jsonb_array_length(v_regels), 'zonder_lid', v_leeg, 'regels', v_regels);
end
$$;

revoke all on function public.oud_papier_aanvullen(boolean) from public, anon;
grant execute on function public.oud_papier_aanvullen(boolean) to authenticated;
