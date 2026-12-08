-- Een dienst overnemen door een gewoon lid (bespreking bestuur 7 december 2026): als iemand ziek is, neemt een ander lid de dienst over, zonder dat
-- het bestuur de activiteit hoeft te bewerken.
--
-- Wat er verandert ten opzichte van het overnemen door het bestuur (20261127140000):
--   * elk actief lid (geen beheeraccount) kan een dienst overnemen, niet alleen een beheerder met een recente code;
--   * een gewoon lid alleen bij een gepubliceerde activiteit die hij mag zien, en alleen een rol die een lid zelf mag overdragen
--     (geen BOB; eindverantwoordelijke en bak blijven voor het bestuur). Het bestuur houdt zijn eigen, ruimere rechten (ook concepten, ook BOB);
--   * wie de dienst had, staat daarna op afgemeld voor deze activiteit (een afmelding met `door_overname`). Die telt niet mee voor de
--     maximaal 5 afmeldingen van de Raad van Elf, want de zieke heeft zich niet zelf afgemeld.

alter table public.afmeldingen add column door_overname boolean not null default false;

-- ===== dienst_overnemen =====
create or replace function public.dienst_overnemen(p_activiteit_id uuid, p_lid_id uuid, p_rol text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_ik public.leden%rowtype;
  v_act public.activiteiten%rowtype;
  v_slot public.rol_slots%rowtype;
  v_oud public.leden%rowtype;
  v_beheer boolean;
begin
  -- Een beheerder met een recente code heeft de ruimere rechten van het bestuur; elk ander actief lid kan een gewone dienst overnemen.
  v_beheer := intern.is_beheerder();
  select * into v_ik from public.leden where id = intern.huidig_lid();
  if v_ik.id is null or not v_ik.actief or v_ik.type <> 'lid' or v_ik.alleen_beheer then
    perform intern.fout('geen_lid');
  end if;
  if p_lid_id = v_ik.id then
    perform intern.fout('zelf');
  end if;

  select * into v_act from public.activiteiten where id = p_activiteit_id for update;
  if v_act.id is null then
    perform intern.fout('geen_bezetter');
  end if;
  if v_act.status not in ('concept', 'gepubliceerd') then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'geannuleerd'));
  end if;
  if v_act.eindigt_om <= clock_timestamp() then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'afgelopen'));
  end if;

  -- Een gewoon lid kan alleen een gepubliceerde activiteit overnemen die hij mag zien; een concept bestaat voor hem niet.
  if not v_beheer and (v_act.status <> 'gepubliceerd' or not intern.lid_mag_zien(v_act.id, v_ik.id)) then
    perform intern.fout('geen_bezetter');
  end if;

  select * into v_slot from public.rol_slots where activiteit_id = v_act.id and bezetter_id = p_lid_id for update;
  if v_slot.id is null then
    perform intern.fout('geen_bezetter');
  end if;
  if v_slot.rol_type is distinct from p_rol then
    perform intern.fout('dienst_gewijzigd');
  end if;
  if v_slot.rol_type in ('eindverantwoordelijke', 'bak') then
    perform intern.fout('rol_niet_overneembaar');
  end if;
  -- Een gewoon lid neemt alleen een dienst over die een lid ook zelf mag overdragen.
  if not v_beheer and not exists (select 1 from public.roltypen r where r.code = v_slot.rol_type and r.ruilbaar_door_lid) then
    perform intern.fout('rol_niet_overneembaar');
  end if;
  if exists (select 1 from public.rol_slots s where s.activiteit_id = v_act.id and s.bezetter_id = v_ik.id) then
    perform intern.fout('dubbelboeking');
  end if;
  if v_slot.rol_type = 'drankhaler' and not intern.in_bezettingsgroep(v_ik.id) then
    perform intern.fout('drankhaler_geen_raadslid', jsonb_build_object('lid_id', v_ik.id));
  end if;
  if exists (select 1 from public.afmeldingen af where af.activiteit_id = v_act.id and af.lid_id = v_ik.id) then
    perform intern.fout('zelf_afgemeld');
  end if;

  select * into v_oud from public.leden where id = p_lid_id;
  update public.rol_slots set bezetter_id = v_ik.id where id = v_slot.id;
  -- Wie de dienst had, komt niet meer: afgemeld voor deze activiteit (zonder te tellen voor de limiet van de Raad van Elf). Bij een concept
  -- bestaat er nog geen aanwezigheid, dus dan geen afmelding.
  if v_act.status = 'gepubliceerd' then
    insert into public.afmeldingen (activiteit_id, lid_id, toelichting, door_overname)
    values (v_act.id, p_lid_id, 'Dienst overgenomen door een ander lid', true)
    on conflict (activiteit_id, lid_id) do nothing;
  end if;

  -- Zoals bij ruil_dienst: leden moeten zien dat de bezetting is veranderd, dus bijgewerkt verschuift.
  perform set_config('bk.zichtbaar', v_act.id::text, true);
  update public.activiteiten set naam = naam where id = v_act.id;
  perform set_config('bk.zichtbaar', '', true);

  insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
  values (v_ik.id, 'dienst_overgenomen', 'rol_slots', v_slot.id,
          format('%s %s nam de dienst %s van %s %s over bij %s (%s)', v_ik.voornaam, v_ik.achternaam, v_slot.rol_type,
                 v_oud.voornaam, v_oud.achternaam, v_act.naam, to_char(v_act.datum, 'DD-MM-YYYY')));

  return jsonb_build_object('activiteit_id', v_act.id, 'rol', v_slot.rol_type);
end
$$;

-- ===== meld_af: een afmelding door overname telt niet mee voor de limiet =====
create or replace function public.meld_af(p_activiteit_id uuid, p_toelichting text default null) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lid uuid;
  v_nu timestamptz;
  v_act public.activiteiten%rowtype;
  v_aanwezig int;
  v_afmelding uuid;
  v_raad int;
  v_afgemeld int;
begin
  v_lid := intern.huidig_lid();
  if v_lid is null then
    perform intern.fout('geen_lid');
  end if;

  -- Eerst de lock, dan lezen. Een onbekend id en een verborgen activiteit zien er voor het lid hetzelfde uit.
  if p_activiteit_id is not null then
    select * into v_act from public.activiteiten where id = p_activiteit_id for update;
  end if;
  v_nu := clock_timestamp();
  if v_act.id is null or not intern.lid_mag_zien(v_act.id, v_lid) then
    perform intern.fout('activiteit_niet_open');
  end if;
  -- Pas nu mag de reden genoemd worden: het lid mag de activiteit zien, dus dit verraadt niets.
  if v_act.status <> 'gepubliceerd' then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'geannuleerd'));
  end if;
  if v_act.eindigt_om <= v_nu then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'afgelopen'));
  end if;

  if exists (select 1 from public.afmeldingen af where af.activiteit_id = v_act.id and af.lid_id = v_lid) then
    perform intern.fout('al_afgemeld');
  end if;

  -- Een beheerrol (eindverantwoordelijke, BOB, bak) gaat voor: daar kan een overdracht niets aan veranderen (R4, R23).
  if exists (
    select 1 from public.rol_slots s join public.roltypen r on r.code = s.rol_type
     where s.activiteit_id = v_act.id and s.bezetter_id = v_lid and r.alleen_admin
  ) then
    perform intern.fout('heeft_adminrol');
  end if;
  -- Elk ander slot: eerst ruilen (R7). Niet op de vlag ruilbaar_door_lid: een roltype met beide vlaggen onwaar mag een
  -- bezetter niet "afgemeld en ingedeeld" maken.
  if exists (select 1 from public.rol_slots s where s.activiteit_id = v_act.id and s.bezetter_id = v_lid) then
    perform intern.fout('heeft_ruilbare_rol');
  end if;

  -- De telling in een eigen statement ná de lock: in dezelfde query als de lock gebruikt een stabiele functie de
  -- momentopname van vóór het wachten. Het lid zelf telt mee (actief, type lid, in de doelgroep, nog niet afgemeld).
  v_aanwezig := intern.aantal_aanwezigen(v_act.id);

  -- De regels van de Raad van Elf gelden alleen voor wie in zo'n groep zit: een ander lid kan zich altijd afmelden.
  if intern.in_bezettingsgroep(v_lid) then
    -- Maximaal 5 afmeldingen per seizoen voor seizoensactiviteiten; daarna contact opnemen.
    if v_act.type = 'seizoen' then
      select count(*)::int into v_afgemeld
        from public.afmeldingen af join public.activiteiten a on a.id = af.activiteit_id
       where af.lid_id = v_lid and a.type = 'seizoen' and a.seizoen = v_act.seizoen and a.status = 'gepubliceerd'
         and not af.door_overname;
      if v_afgemeld >= 5 then
        perform intern.fout('afmeldlimiet', jsonb_build_object('max', 5, 'afgemeld', v_afgemeld));
      end if;
    end if;
    -- Minimaal aanwezig: telt alleen de leden van de Raad mee.
    v_raad := intern.aantal_aanwezigen_raad(v_act.id);
    if intern.deadline_verstreken(v_act.afmeld_deadline, v_nu)
       and v_act.min_aanwezigen is not null
       and v_raad - 1 < v_act.min_aanwezigen then
      perform intern.fout('onder_ondergrens', jsonb_build_object(
        'min', v_act.min_aanwezigen, 'aanwezigen_nu', v_raad, 'aanwezigen_na', v_raad - 1));
    end if;
  end if;

  insert into public.afmeldingen (activiteit_id, lid_id, toelichting)
  values (v_act.id, v_lid, intern.afmeldtoelichting(p_toelichting))
  returning id into v_afmelding;

  -- Geen toelichting en geen naam in het log (Bouwbesluiten 4.6).
  insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
  values (v_lid, 'afgemeld', 'afmeldingen', v_afmelding, format('afgemeld voor activiteit %s', v_act.id));

  return jsonb_build_object('activiteit_id', v_act.id, 'aanwezigen', v_aanwezig - 1);
end
$$;
