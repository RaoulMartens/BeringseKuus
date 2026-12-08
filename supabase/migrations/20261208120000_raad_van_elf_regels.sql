-- Regels voor de Raad van Elf (bespreking bestuur van 7 december 2026).
--
-- Drie regels gelden alleen voor leden van een groep met `bezettingsregels` (nu: Raad van Elf; per vereniging instelbaar):
--   * de rol drankhaler is alleen voor hen (nieuwe indelingen en ruilen; wie er al staat blijft staan);
--   * "Minimaal aanwezig" telt alleen hen mee, en blokkeert alleen hun afmelding;
--   * ze mogen zich per seizoen maximaal 5 keer afmelden voor een seizoensactiviteit; daarna moeten ze contact opnemen
--     (foutcode afmeldlimiet). Oud papier telt niet mee.
-- Voor andere leden (bijvoorbeeld Dames) geldt dus geen deadline-blokkade en geen limiet.

alter table public.groepen add column bezettingsregels boolean not null default false;
update public.groepen set bezettingsregels = true where naam = 'Raad van Elf';

-- Valt dit lid onder de regels van de Raad van Elf? Een externe helper hoort bij geen groep en valt er dus buiten.
create function intern.in_bezettingsgroep(p_lid uuid) returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.lid_groep lg
      join public.groepen g on g.id = lg.groep_id
     where lg.lid_id = p_lid and g.bezettingsregels
  )
$$;

-- Aanwezigen die onder de regels vallen: zoals aantal_aanwezigen (doelgroep, niet afgemeld, zonder beheeraccounts), maar alleen leden van
-- een groep met bezettingsregels. Dit is het getal waar "Minimaal aanwezig" mee wordt vergeleken.
create function intern.aantal_aanwezigen_raad(p_activiteit uuid) returns int
language sql stable security definer
set search_path = ''
as $$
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
$$;

revoke all on function intern.in_bezettingsgroep(uuid), intern.aantal_aanwezigen_raad(uuid) from public, anon, authenticated;

-- ===== meld_af: minimum en limiet alleen voor de Raad van Elf =====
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
       where af.lid_id = v_lid and a.type = 'seizoen' and a.seizoen = v_act.seizoen and a.status = 'gepubliceerd';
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

-- ===== ruil_dienst: drankhaler alleen voor de Raad van Elf =====
create or replace function public.ruil_dienst(p_rol_slot_id uuid, p_vervanger_id uuid) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_lid uuid;
  v_nu timestamptz;
  v_act_id uuid;
  v_act public.activiteiten%rowtype;
  v_slot public.rol_slots%rowtype;
  v_ruilbaar boolean;
  v_vervanger public.leden%rowtype;
begin
  v_lid := intern.huidig_lid();
  if v_lid is null then
    perform intern.fout('geen_lid');
  end if;

  -- Het slot-id verraadt niets over de activiteit: eerst zonder lock opzoeken om de activiteit te kennen, dan de lock op
  -- de activiteit, dan het slot opnieuw lezen (de bezetter kan intussen zijn veranderd). Geen slot, op welk moment ook,
  -- is altijd geen_bezetter.
  if p_rol_slot_id is not null then
    select s.activiteit_id into v_act_id from public.rol_slots s where s.id = p_rol_slot_id;
  end if;
  if v_act_id is null then
    perform intern.fout('geen_bezetter');
  end if;
  select * into v_act from public.activiteiten where id = v_act_id for update;
  v_nu := clock_timestamp();
  if v_act.id is null then
    perform intern.fout('geen_bezetter');
  end if;
  select * into v_slot from public.rol_slots where id = p_rol_slot_id for update;
  -- Een slot van een ander, een leeg slot en een slot in een verborgen activiteit (een lid kan in een concept staan)
  -- zien er hetzelfde uit; daarna kan een reden nooit iets over een verborgen activiteit verraden.
  if v_slot.id is null or v_slot.bezetter_id is distinct from v_lid or not intern.lid_mag_zien(v_act.id, v_lid) then
    perform intern.fout('geen_bezetter');
  end if;

  select r.ruilbaar_door_lid into v_ruilbaar from public.roltypen r where r.code = v_slot.rol_type;
  if v_ruilbaar is not true then
    perform intern.fout('rol_niet_ruilbaar');
  end if;

  if v_act.status <> 'gepubliceerd' then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'geannuleerd'));
  end if;
  if v_act.eindigt_om <= v_nu then
    perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'afgelopen'));
  end if;

  -- De vervanger: een actief lid van type lid (R14, R17), niet het lid zelf, dat de activiteit mag zien (R22). for share
  -- sluit een gelijktijdig inactief zetten uit zonder dat ledenbeheer de lock op de activiteit hoeft te nemen.
  if p_vervanger_id is not null then
    select * into v_vervanger from public.leden where id = p_vervanger_id for share;
  end if;
  if v_vervanger.id is null or v_vervanger.id = v_lid or not v_vervanger.actief or v_vervanger.type <> 'lid'
     or not intern.lid_mag_zien(v_act.id, v_vervanger.id) then
    perform intern.fout('vervanger_ongeldig', jsonb_build_object('lid_id', p_vervanger_id));
  end if;
  -- Drankhaler is alleen voor de Raad van Elf.
  if v_slot.rol_type = 'drankhaler' and not intern.in_bezettingsgroep(v_vervanger.id) then
    perform intern.fout('drankhaler_geen_raadslid', jsonb_build_object('lid_id', v_vervanger.id));
  end if;
  if exists (select 1 from public.afmeldingen af where af.activiteit_id = v_act.id and af.lid_id = v_vervanger.id) then
    perform intern.fout('vervanger_afgemeld');
  end if;
  -- De eindtoestand zelf toetsen: de constraint geen_dubbelboeking is uitgesteld en blijft alleen het vangnet bij commit (R6, R20).
  if exists (select 1 from public.rol_slots s where s.activiteit_id = v_act.id and s.bezetter_id = v_vervanger.id) then
    perform intern.fout('dubbelboeking');
  end if;

  -- In één update van het lid naar de vervanger: er ontstaat geen lege plek (R2).
  update public.rol_slots set bezetter_id = v_vervanger.id where id = v_slot.id;

  -- Leden moeten zien dat de bezetting is veranderd, dus bijgewerkt verschuift. Dat gaat via een update zonder
  -- wijziging op de activiteit: de trigger activiteit_vangnet zet bijgewerkt als bk.zichtbaar naar deze activiteit wijst.
  -- NIET versie = versie + 1: zie de kop van deze migratie.
  perform set_config('bk.zichtbaar', v_act.id::text, true);
  update public.activiteiten set naam = naam where id = v_act.id;
  perform set_config('bk.zichtbaar', '', true);

  -- Alleen id's, geen namen: dit wijkt bewust af van het indelen in activiteit_opslaan.
  insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
  values (v_lid, 'dienst_geruild', 'rol_slots', v_slot.id,
          format('dienst bij activiteit %s overgedragen van lid %s aan lid %s', v_act.id, v_lid, v_vervanger.id));

  return jsonb_build_object('rol_slot_id', v_slot.id, 'activiteit_id', v_act.id);
end
$$;

-- ===== beschikbare_vervangers: bij een drankhaler-dienst alleen de Raad van Elf te kiezen =====
create or replace function public.beschikbare_vervangers(p_activiteit_id uuid)
returns table (lid_id uuid, voornaam text, achternaam text, beschikbaar boolean, reden text)
language sql stable security definer
set search_path = ''
as $$
  select l.id, l.voornaam, l.achternaam,
         (af.id is null and bz.id is null and not (drank.id is not null and not intern.in_bezettingsgroep(l.id))),
         case when af.id is not null then 'afgemeld' when bz.id is not null then 'al_ingedeeld'
              when drank.id is not null and not intern.in_bezettingsgroep(l.id) then 'geen_raadslid' end
    from public.activiteiten a
    join public.leden l on l.actief and l.type = 'lid' and not l.alleen_beheer and l.id <> intern.huidig_lid()
    left join public.afmeldingen af on af.activiteit_id = a.id and af.lid_id = l.id
    left join public.rol_slots bz on bz.activiteit_id = a.id and bz.bezetter_id = l.id
    left join public.rol_slots drank on drank.activiteit_id = a.id and drank.bezetter_id = intern.huidig_lid()
                                    and drank.rol_type = 'drankhaler'
   where a.id = p_activiteit_id
     and a.status = 'gepubliceerd'
     and a.eindigt_om > clock_timestamp()
     and intern.lid_mag_zien(a.id, intern.huidig_lid())
     and intern.lid_mag_zien(a.id, l.id)
     and exists (
       select 1 from public.rol_slots s join public.roltypen r on r.code = s.rol_type
        where s.activiteit_id = a.id and s.bezetter_id = intern.huidig_lid() and r.ruilbaar_door_lid)
   order by l.achternaam, l.voornaam
$$;

-- ===== dienst_overnemen: een drankhaler-dienst neemt alleen de Raad van Elf over =====
create or replace function public.dienst_overnemen(p_activiteit_id uuid, p_lid_id uuid, p_rol text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_ik public.leden%rowtype;
  v_act public.activiteiten%rowtype;
  v_slot public.rol_slots%rowtype;
  v_oud public.leden%rowtype;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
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

-- ===== activiteit_opslaan: nieuwe drankhalers alleen uit de Raad van Elf =====
create or replace function public.activiteit_opslaan(
  p_activiteit_id uuid default null,
  p_velden jsonb default '{}'::jsonb,
  p_wijzigingen jsonb default '[]'::jsonb,
  p_publiceren boolean default false,
  p_verwachte_versie int default null
) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  v_toegestaan constant text[] := array['naam', 'datum', 'verzameltijd', 'starttijd', 'eindtijd', 'locatie',
    'bus_vertrektijd', 'bus_locatie', 'notitie', 'afmeld_deadline', 'min_aanwezigen', 'groepen'];
  v_lid uuid;
  v_nu timestamptz;
  v_nieuw boolean := p_activiteit_id is null;
  v_id uuid := p_activiteit_id;
  v_rij public.activiteiten%rowtype;
  v_status text := 'concept';
  v_sleutel text;
  v_naam text;
  v_datum date;
  v_verzameltijd time;
  v_starttijd time;
  v_eindtijd time;
  v_locatie text;
  v_bus_vertrektijd time;
  v_bus_locatie text;
  v_notitie text;
  v_deadline timestamptz;
  v_min int;
  v_groepen uuid[];
  v_groepen_oud uuid[] := '{}';
  v_groepen_gewijzigd boolean := false;
  v_doelgroep uuid[];
  v_groep_element jsonb;
  v_ontbreekt text[] := '{}';
  v_veranderd text[] := '{}';
  v_gewijzigd boolean := false;
  v_zichtbaar boolean := false;
  v_regel jsonb;
  v_regelnummer int;
  v_handeling text;
  v_rol text;
  v_helper text;
  v_voornaam text;
  v_achternaam text;
  v_tijdelijk text;
  v_tijdelijke text[] := '{}';
  v_plekken jsonb := '{}'::jsonb;
  v_slot public.rol_slots%rowtype;
  v_slot_id uuid;
  v_volgorde int;
  v_lid_id uuid;
  v_lid_rij public.leden%rowtype;
  v_verwacht uuid;
  v_toegewezen uuid[] := '{}';
  v_oude_naam text;
  v_afgelopen boolean := false;
  v_ev public.rol_slots%rowtype;
  v_telefoon text;
  v_mist text[];
  v_buiten uuid[];
  v_dubbel uuid[];
  v_versie int;
begin
  -- Eerst wie belt, ook voor een onbekend id.
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  v_lid := intern.huidig_lid();

  if p_velden is null then p_velden := '{}'::jsonb; end if;
  if p_wijzigingen is null then p_wijzigingen := '[]'::jsonb; end if;
  p_publiceren := coalesce(p_publiceren, false);
  if jsonb_typeof(p_velden) <> 'object' then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'velden'));
  end if;
  if jsonb_typeof(p_wijzigingen) <> 'array' then
    perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', null));
  end if;

  if v_nieuw then
    -- Een versie zonder id: het id is vermoedelijk kwijtgeraakt; dat mag niet stil een nieuwe activiteit worden.
    if p_verwachte_versie is not null then
      perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'verwachte_versie'));
    end if;
    v_nu := clock_timestamp();
    v_min := 13;
  else
    -- De lock op de activiteit, als eerste na de rechtencontrole (V8 4.1); daarna pas de klok.
    select * into v_rij from public.activiteiten where id = v_id for update;
    if not found then
      perform intern.fout('activiteit_onbekend');
    end if;
    v_nu := clock_timestamp();
    if p_verwachte_versie is null then
      perform intern.fout('veld_ontbreekt', jsonb_build_object('velden', jsonb_build_array('verwachte_versie')));
    end if;
    if p_verwachte_versie <> v_rij.versie then
      perform intern.fout('versie_verouderd', jsonb_build_object('versie', v_rij.versie));
    end if;
    -- Geannuleerd, of een gepubliceerde die al geweest is (R15, R16): niet meer te wijzigen. Een concept altijd wel.
    if v_rij.status = 'geannuleerd' then
      perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'geannuleerd'));
    end if;
    -- Een gepubliceerde die al geweest is: alleen de indeling (de plekken) mag achteraf nog, zodat het overzicht
    -- klopt. Velden, doelgroep en publiceren niet (bestuur, 7-12-2026).
    if v_rij.status = 'gepubliceerd' and v_rij.eindigt_om <= v_nu then
      v_afgelopen := true;
      if p_publiceren or p_velden <> '{}'::jsonb then
        perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'afgelopen'));
      end if;
    end if;
    if p_publiceren and v_rij.status <> 'concept' then
      perform intern.fout('alleen_concept');
    end if;
    v_status := v_rij.status;
    v_naam := v_rij.naam; v_datum := v_rij.datum; v_verzameltijd := v_rij.verzameltijd;
    v_starttijd := v_rij.starttijd; v_eindtijd := v_rij.eindtijd; v_locatie := v_rij.locatie;
    v_bus_vertrektijd := v_rij.bus_vertrektijd; v_bus_locatie := v_rij.bus_locatie; v_notitie := v_rij.notitie;
    v_deadline := v_rij.afmeld_deadline; v_min := v_rij.min_aanwezigen;
    select coalesce(array_agg(groep_id order by groep_id), '{}') into v_groepen_oud
      from public.activiteit_groep where activiteit_id = v_id;
  end if;

  -- De velden: alleen de toegestane sleutels, elk van het goede soort.
  for v_sleutel in select jsonb_object_keys(p_velden) loop
    if v_sleutel <> all (v_toegestaan) then
      perform intern.fout('veld_ongeldig', jsonb_build_object('veld', v_sleutel));
    end if;
  end loop;
  if p_velden ? 'naam' then v_naam := intern.json_tekst(p_velden -> 'naam', 'naam', 200); end if;
  if p_velden ? 'datum' then v_datum := intern.json_datum(p_velden -> 'datum', 'datum'); end if;
  if p_velden ? 'verzameltijd' then
    v_verzameltijd := intern.json_tijd(p_velden -> 'verzameltijd', 'verzameltijd');
  end if;
  if p_velden ? 'starttijd' then v_starttijd := intern.json_tijd(p_velden -> 'starttijd', 'starttijd'); end if;
  if p_velden ? 'eindtijd' then v_eindtijd := intern.json_tijd(p_velden -> 'eindtijd', 'eindtijd'); end if;
  if p_velden ? 'locatie' then v_locatie := intern.json_tekst(p_velden -> 'locatie', 'locatie', 200); end if;
  if p_velden ? 'bus_vertrektijd' then
    v_bus_vertrektijd := intern.json_tijd(p_velden -> 'bus_vertrektijd', 'bus_vertrektijd');
  end if;
  if p_velden ? 'bus_locatie' then
    v_bus_locatie := intern.json_tekst(p_velden -> 'bus_locatie', 'bus_locatie', 200);
  end if;
  if p_velden ? 'notitie' then v_notitie := intern.json_tekst(p_velden -> 'notitie', 'notitie'); end if;
  if p_velden ? 'afmeld_deadline' then
    v_deadline := intern.json_tijdstip(p_velden -> 'afmeld_deadline', 'afmeld_deadline');
  end if;
  if p_velden ? 'min_aanwezigen' then v_min := intern.json_geheel(p_velden -> 'min_aanwezigen', 'min_aanwezigen'); end if;

  if v_starttijd is not null and v_eindtijd is not null and v_starttijd = v_eindtijd then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'eindtijd'));
  end if;
  if v_min is not null and v_min < 1 then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'min_aanwezigen'));
  end if;

  -- De doelgroep: de volledige nieuwe lijst; leeg = iedereen.
  if p_velden ? 'groepen' then
    v_groepen := '{}';
    if jsonb_typeof(p_velden -> 'groepen') = 'array' then
      for v_groep_element in select * from jsonb_array_elements(p_velden -> 'groepen') loop
        v_groepen := v_groepen || intern.json_uuid(v_groep_element, 'groepen', 'groep_onbekend');
      end loop;
    elsif jsonb_typeof(p_velden -> 'groepen') <> 'null' then
      perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'groepen'));
    end if;
    select coalesce(array_agg(g order by g), '{}') into v_groepen from (select distinct g from unnest(v_groepen) g) d;
    if (select count(*) from public.groepen where id = any (v_groepen)) <> coalesce(cardinality(v_groepen), 0) then
      perform intern.fout('groep_onbekend');
    end if;
    v_groepen_gewijzigd := v_groepen is distinct from v_groepen_oud;
    v_doelgroep := v_groepen;
  else
    v_doelgroep := v_groepen_oud;
  end if;

  -- Naam en datum zijn altijd verplicht (besluit 2); starttijd, eindtijd en locatie ook zodra de activiteit gepubliceerd
  -- is. Een concept mag ze leeg hebben; om te publiceren eist de eindtoestand ze (hieronder).
  if v_naam is null then v_ontbreekt := array_append(v_ontbreekt, 'naam'); end if;
  if v_datum is null then v_ontbreekt := array_append(v_ontbreekt, 'datum'); end if;
  if v_status = 'gepubliceerd' then
    if v_starttijd is null then v_ontbreekt := array_append(v_ontbreekt, 'starttijd'); end if;
    if v_eindtijd is null then v_ontbreekt := array_append(v_ontbreekt, 'eindtijd'); end if;
    if v_locatie is null then v_ontbreekt := array_append(v_ontbreekt, 'locatie'); end if;
  end if;
  if cardinality(v_ontbreekt) > 0 then
    perform intern.fout('veld_ontbreekt', jsonb_build_object('velden', to_jsonb(v_ontbreekt)));
  end if;

  -- Schrijven: aanmaken, of de velden die echt veranderen (een gelijke waarde is geen wijziging).
  if v_nieuw then
    insert into public.activiteiten (naam, datum, verzameltijd, starttijd, eindtijd, locatie, bus_vertrektijd,
                                     bus_locatie, notitie, afmeld_deadline, min_aanwezigen)
    values (v_naam, v_datum, v_verzameltijd, v_starttijd, v_eindtijd, v_locatie, v_bus_vertrektijd, v_bus_locatie,
            v_notitie, v_deadline, v_min)
    returning id into v_id;
    -- Precies één lege plek eindverantwoordelijke (Bouwbesluiten 4.4), aan te wijzen met 'eindverantwoordelijke'.
    insert into public.rol_slots (activiteit_id, rol_type, volgorde) values (v_id, 'eindverantwoordelijke', 0)
    returning id into v_slot_id;
    v_plekken := jsonb_build_object('eindverantwoordelijke', v_slot_id);
    -- De BOB-plek maakte de trigger al aan; aan te wijzen met 'bob', net als de eindverantwoordelijke.
    v_plekken := v_plekken || jsonb_build_object('bob', (select id from public.rol_slots where activiteit_id = v_id and rol_type = 'bob' limit 1));
    insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
    values (v_lid, 'activiteit_aangemaakt', 'activiteiten', v_id,
            format('%s (%s) aangemaakt als concept', v_naam, to_char(v_datum, 'DD-MM-YYYY')));
  else
    if v_naam is distinct from v_rij.naam then v_veranderd := array_append(v_veranderd, 'naam'); end if;
    if v_datum is distinct from v_rij.datum then v_veranderd := array_append(v_veranderd, 'datum'); end if;
    if v_verzameltijd is distinct from v_rij.verzameltijd then v_veranderd := array_append(v_veranderd, 'verzameltijd'); end if;
    if v_starttijd is distinct from v_rij.starttijd then v_veranderd := array_append(v_veranderd, 'starttijd'); end if;
    if v_eindtijd is distinct from v_rij.eindtijd then v_veranderd := array_append(v_veranderd, 'eindtijd'); end if;
    if v_locatie is distinct from v_rij.locatie then v_veranderd := array_append(v_veranderd, 'locatie'); end if;
    if v_bus_vertrektijd is distinct from v_rij.bus_vertrektijd then v_veranderd := array_append(v_veranderd, 'bus_vertrektijd'); end if;
    if v_bus_locatie is distinct from v_rij.bus_locatie then v_veranderd := array_append(v_veranderd, 'bus_locatie'); end if;
    if v_notitie is distinct from v_rij.notitie then v_veranderd := array_append(v_veranderd, 'notitie'); end if;
    if v_deadline is distinct from v_rij.afmeld_deadline then v_veranderd := array_append(v_veranderd, 'afmeld_deadline'); end if;
    if v_min is distinct from v_rij.min_aanwezigen then v_veranderd := array_append(v_veranderd, 'min_aanwezigen'); end if;
    if cardinality(v_veranderd) > 0 then
      update public.activiteiten
         set naam = v_naam, datum = v_datum, verzameltijd = v_verzameltijd, starttijd = v_starttijd,
             eindtijd = v_eindtijd, locatie = v_locatie, bus_vertrektijd = v_bus_vertrektijd,
             bus_locatie = v_bus_locatie, notitie = v_notitie, afmeld_deadline = v_deadline,
             min_aanwezigen = v_min
       where id = v_id;
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (v_lid, 'activiteit_gewijzigd', 'activiteiten', v_id,
              format('%s (%s): %s gewijzigd', v_naam, to_char(v_datum, 'DD-MM-YYYY'), array_to_string(v_veranderd, ', ')));
      v_gewijzigd := true; v_zichtbaar := true;
    end if;
  end if;

  if v_groepen_gewijzigd then
    delete from public.activiteit_groep where activiteit_id = v_id;
    insert into public.activiteit_groep (activiteit_id, groep_id) select v_id, g from unnest(v_groepen) g;
    if not v_nieuw then
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (v_lid, 'doelgroep_gewijzigd', 'activiteiten', v_id,
              format('%s (%s): doelgroep gewijzigd', v_naam, to_char(v_datum, 'DD-MM-YYYY')));
      v_gewijzigd := true; v_zichtbaar := true;
    end if;
  end if;

  -- De plekken, in de volgorde van de lijst. Elke regel heeft een handeling.
  v_regelnummer := -1;
  for v_regel in select * from jsonb_array_elements(p_wijzigingen) loop
    v_regelnummer := v_regelnummer + 1;
    if jsonb_typeof(v_regel) <> 'object' or jsonb_typeof(v_regel -> 'handeling') <> 'string' then
      perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
    end if;
    v_handeling := v_regel ->> 'handeling';

    if v_handeling = 'plek_toevoegen' then
      v_rol := v_regel ->> 'rol_type';
      v_tijdelijk := v_regel ->> 'tijdelijk_id';
      -- 'eindverantwoordelijke' is gereserveerd voor de plek die bij het aanmaken al bestaat.
      if v_rol is null or v_tijdelijk is null or jsonb_typeof(v_regel -> 'tijdelijk_id') <> 'string'
         or v_tijdelijk = '' or v_tijdelijk = 'eindverantwoordelijke' or v_tijdelijk = any (v_tijdelijke)
         or not exists (select 1 from public.roltypen where code = v_rol) then
        perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
      end if;
      if v_rol in ('eindverantwoordelijke', 'bak', 'bob') then
        perform intern.fout('niet_ondersteund', jsonb_build_object('onderdeel', 'plek ' || v_rol, 'regel', v_regelnummer));
      end if;
      v_tijdelijke := v_tijdelijke || v_tijdelijk;
      select coalesce(max(volgorde), 0) + 1 into v_volgorde from public.rol_slots where activiteit_id = v_id;
      insert into public.rol_slots (activiteit_id, rol_type, volgorde) values (v_id, v_rol, v_volgorde)
      returning id into v_slot_id;
      v_plekken := v_plekken || jsonb_build_object(v_tijdelijk, v_slot_id);
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (v_lid, 'plek_toegevoegd', 'rol_slots', v_slot_id,
              format('Plek %s toegevoegd bij %s (%s)', v_rol, v_naam, to_char(v_datum, 'DD-MM-YYYY')));
      v_gewijzigd := true;

    elsif v_handeling = 'plek_weghalen' then
      v_slot_id := intern.json_uuid(v_regel -> 'rol_slot_id', 'rol_slot_id', 'wijziging_ongeldig');
      -- De plek moet bij déze activiteit horen, anders raakt een verzoek voor A een plek van B (Bouwbesluiten 4.4).
      select * into v_slot from public.rol_slots where id = v_slot_id and activiteit_id = v_id;
      if not found then
        perform intern.fout('plek_onbekend', jsonb_build_object('regel', v_regelnummer));
      end if;
      if v_slot.rol_type = 'eindverantwoordelijke' then
        perform intern.fout('eindverantwoordelijke_verplicht', jsonb_build_object('regel', v_regelnummer));
      end if;
      -- De BOB-plek is er altijd (bestuur, 7-12-2026): de laatste kan niet weg, alleen leeg.
      if v_slot.rol_type = 'bob' and not exists (select 1 from public.rol_slots
                                                  where activiteit_id = v_id and rol_type = 'bob' and id <> v_slot_id) then
        perform intern.fout('niet_ondersteund', jsonb_build_object('onderdeel', 'laatste BOB-plek', 'regel', v_regelnummer));
      end if;
      if v_slot.rol_type = 'bak' then
        perform intern.fout('niet_ondersteund', jsonb_build_object('onderdeel', 'plek bak', 'regel', v_regelnummer));
      end if;
      -- Bezet op dit moment in de reeks: "eraf halen" is een leegmaken en daarna een weghalen in één aanroep.
      if v_slot.bezetter_id is not null then
        perform intern.fout('plek_niet_leeg', jsonb_build_object('regel', v_regelnummer));
      end if;
      delete from public.rol_slots where id = v_slot_id;
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (v_lid, 'plek_weggehaald', 'rol_slots', v_slot_id,
              format('Plek %s weggehaald bij %s (%s)', v_slot.rol_type, v_naam, to_char(v_datum, 'DD-MM-YYYY')));
      v_gewijzigd := true;

    elsif v_handeling in ('toewijzen', 'leegmaken') then
      -- De plek: bij toewijzen ook een plek die eerder in deze lijst is toegevoegd (tijdelijk_id).
      if v_handeling = 'toewijzen' and v_regel ? 'tijdelijk_id' then
        if v_regel ? 'rol_slot_id' or jsonb_typeof(v_regel -> 'tijdelijk_id') <> 'string'
           or not (v_plekken ? (v_regel ->> 'tijdelijk_id')) then
          perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
        end if;
        v_slot_id := (v_plekken ->> (v_regel ->> 'tijdelijk_id'))::uuid;
      else
        v_slot_id := intern.json_uuid(v_regel -> 'rol_slot_id', 'rol_slot_id', 'wijziging_ongeldig');
      end if;
      select * into v_slot from public.rol_slots where id = v_slot_id and activiteit_id = v_id;
      if not found then
        perform intern.fout('plek_onbekend', jsonb_build_object('regel', v_regelnummer));
      end if;
      if v_slot.rol_type = 'bak' then
        perform intern.fout('niet_ondersteund', jsonb_build_object('onderdeel', 'plek bak', 'regel', v_regelnummer));
      end if;

      -- Wie de beheerder op deze plek zag staan (UC-005 AF-8): verplicht, ook als het niemand was (null).
      if not (v_regel ? 'verwachte_bezetter') then
        perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
      end if;
      if jsonb_typeof(v_regel -> 'verwachte_bezetter') = 'null' then
        v_verwacht := null;
      elsif jsonb_typeof(v_regel -> 'verwachte_bezetter') = 'string' then
        v_verwacht := intern.json_uuid(v_regel -> 'verwachte_bezetter', 'verwachte_bezetter', 'wijziging_ongeldig');
      else
        perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
      end if;
      if v_handeling = 'leegmaken' and v_verwacht is null then
        perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
      end if;
      if v_verwacht is distinct from v_slot.bezetter_id then
        perform intern.fout('slot_gewijzigd', jsonb_build_object('rol_slot_id', v_slot_id,
          'bezetter_id', v_slot.bezetter_id, 'regel', v_regelnummer));
      end if;

      if v_handeling = 'toewijzen' then
        if v_regel ? 'nieuwe_helper' then
          -- Iemand van buiten de vereniging, hier voor het eerst ingevoerd: alleen een naam (de opdrachtgever: "gewoon een
          -- naam"). Het eerste woord wordt de voornaam, de rest de achternaam (leeg mag bij een externe helper). Hij logt
          -- niet in, heeft geen e-mailadres of telefoon (geen rij in leden_prive) en hoort bij geen groep (R17, R22). Of hij
          -- op deze plek mag staan (geen eindverantwoordelijke), toetst de controle hieronder, zoals bij elke externe
          -- helper.
          if v_regel ? 'lid_id' or jsonb_typeof(v_regel -> 'nieuwe_helper') <> 'string' then
            perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
          end if;
          v_helper := intern.json_tekst(to_jsonb(regexp_replace(v_regel ->> 'nieuwe_helper', '[[:space:]]+', ' ', 'g')),
                                        'helper_naam', 100);
          if v_helper is null then
            perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'helper_naam', 'regel', v_regelnummer));
          end if;
          v_voornaam := split_part(v_helper, ' ', 1);
          v_achternaam := btrim(substr(v_helper, char_length(v_voornaam) + 1));
          insert into public.leden (voornaam, achternaam, type) values (v_voornaam, v_achternaam, 'extern')
          returning id into v_lid_id;
          insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
          values (v_lid, 'helper_toegevoegd', 'leden', v_lid_id,
                  format('Externe helper toegevoegd bij %s (%s)', v_naam, to_char(v_datum, 'DD-MM-YYYY')));
        else
          v_lid_id := intern.json_uuid(v_regel -> 'lid_id', 'lid_id', 'wijziging_ongeldig');
        end if;
        select * into v_lid_rij from public.leden where id = v_lid_id;
        if not found or not v_lid_rij.actief then
          perform intern.fout('lid_inactief', jsonb_build_object('lid_id', v_lid_id, 'regel', v_regelnummer));
        end if;
        -- Een externe helper mag elke rol hebben behalve eindverantwoordelijke (R17, aangepast 09-11-2026: ook BOB).
        if v_lid_rij.type = 'extern' and v_slot.rol_type = 'eindverantwoordelijke' then
          perform intern.fout('extern_niet_toegestaan', jsonb_build_object('lid_id', v_lid_id, 'regel', v_regelnummer));
        end if;
        if exists (select 1 from public.afmeldingen where activiteit_id = v_id and lid_id = v_lid_id) then
          perform intern.fout('lid_afgemeld', jsonb_build_object('lid_id', v_lid_id, 'regel', v_regelnummer));
        end if;
        -- Wie er al zit, toewijzen is geen wijziging: geen versie, geen log, geen bijgewerkt.
        if v_slot.bezetter_id is distinct from v_lid_id then
          -- Drankhaler is alleen voor de Raad van Elf (wie er al staat blijft staan: dat is geen nieuwe toewijzing).
          if v_slot.rol_type = 'drankhaler' and not intern.in_bezettingsgroep(v_lid_id) then
            perform intern.fout('drankhaler_geen_raadslid', jsonb_build_object('lid_id', v_lid_id, 'regel', v_regelnummer));
          end if;
          update public.rol_slots set bezetter_id = v_lid_id where id = v_slot_id;
          insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
          values (v_lid, 'plek_toegewezen', 'rol_slots', v_slot_id,
                  format('%s %s ingedeeld als %s bij %s (%s)', v_lid_rij.voornaam, v_lid_rij.achternaam, v_slot.rol_type,
                         v_naam, to_char(v_datum, 'DD-MM-YYYY')));
          v_toegewezen := v_toegewezen || v_lid_id;
          v_gewijzigd := true; v_zichtbaar := true;
        end if;
      else
        -- Bij een gepubliceerde activiteit kan de eindverantwoordelijke alleen rechtstreeks worden vervangen (R21).
        if v_slot.rol_type = 'eindverantwoordelijke' and v_status = 'gepubliceerd' then
          perform intern.fout('eindverantwoordelijke_verplicht', jsonb_build_object('reden', 'leeg', 'regel', v_regelnummer));
        end if;
        select voornaam || ' ' || achternaam into v_oude_naam from public.leden where id = v_slot.bezetter_id;
        update public.rol_slots set bezetter_id = null where id = v_slot_id;
        insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
        values (v_lid, 'plek_leeggemaakt', 'rol_slots', v_slot_id,
                format('%s van %s bij %s (%s) af', v_oude_naam, v_slot.rol_type, v_naam, to_char(v_datum, 'DD-MM-YYYY')));
        v_gewijzigd := true; v_zichtbaar := true;
      end if;
    else
      perform intern.fout('wijziging_ongeldig', jsonb_build_object('regel', v_regelnummer));
    end if;
  end loop;

  -- ===== De eindtoestand, na alle wijzigingen samen =====
  -- Doelgroep (R22): alleen interne leden horen erbij; externe helpers vallen erbuiten. doelgroep_conflict geldt als de
  -- groepen in deze aanroep veranderen, voor wie al was ingedeeld; lid_buiten_doelgroep voor wie nu is toegewezen. Een
  -- schending die er al was en niet in deze aanroep ontstaat, blokkeert niets.
  if cardinality(v_doelgroep) > 0 then
    if v_groepen_gewijzigd then
      select coalesce(array_agg(distinct s.bezetter_id), '{}') into v_buiten
        from public.rol_slots s join public.leden l on l.id = s.bezetter_id
       where s.activiteit_id = v_id and l.type = 'lid' and not (s.bezetter_id = any (v_toegewezen))
         and not exists (select 1 from public.lid_groep lg
                          where lg.lid_id = s.bezetter_id and lg.groep_id = any (v_doelgroep));
      if cardinality(v_buiten) > 0 then
        perform intern.fout('doelgroep_conflict', jsonb_build_object('lid_ids', to_jsonb(v_buiten)));
      end if;
    end if;
    select s.bezetter_id into v_lid_id
      from public.rol_slots s join public.leden l on l.id = s.bezetter_id
     where s.activiteit_id = v_id and l.type = 'lid' and s.bezetter_id = any (v_toegewezen)
       and not exists (select 1 from public.lid_groep lg where lg.lid_id = s.bezetter_id and lg.groep_id = any (v_doelgroep))
     limit 1;
    if v_lid_id is not null then
      perform intern.fout('lid_buiten_doelgroep', jsonb_build_object('lid_id', v_lid_id));
    end if;
  end if;

  -- Geen dubbelboeking (R6, R20). De constraint geen_dubbelboeking blijft het vangnet; hier is de nette melding.
  select coalesce(array_agg(d.bezetter_id), '{}') into v_dubbel
    from (select bezetter_id from public.rol_slots
           where activiteit_id = v_id and bezetter_id is not null
           group by bezetter_id having count(*) > 1) d;
  if cardinality(v_dubbel) > 0 then
    perform intern.fout('dubbelboeking', jsonb_build_object('lid_ids', to_jsonb(v_dubbel)));
  end if;

  -- Publiceren, en een gepubliceerde activiteit bewaken (R21).
  if (p_publiceren or v_status = 'gepubliceerd') and not v_afgelopen then
    select * into v_ev from public.rol_slots where activiteit_id = v_id and rol_type = 'eindverantwoordelijke';
    if v_ev.bezetter_id is not null then
      select nullif(btrim(p.telefoon), '') into v_telefoon from public.leden_prive p where p.lid_id = v_ev.bezetter_id;
    end if;
    if p_publiceren then
      v_mist := '{}';
      if v_starttijd is null then v_mist := array_append(v_mist, 'starttijd'); end if;
      -- Oud papier heeft geen eindtijd en geen eindverantwoordelijke nodig (bestuur, 7-12-2026).
      if v_eindtijd is null and coalesce(v_rij.type, '') <> 'oud_papier' then v_mist := array_append(v_mist, 'eindtijd'); end if;
      if v_locatie is null then v_mist := array_append(v_mist, 'locatie'); end if;
      if coalesce(v_rij.type, '') = 'oud_papier' then
        null;
      elsif v_ev.bezetter_id is null then
        v_mist := array_append(v_mist, 'eindverantwoordelijke');
      elsif v_telefoon is null then
        v_mist := array_append(v_mist, 'telefoon_eindverantwoordelijke');
      end if;
      if cardinality(v_mist) > 0 then
        perform intern.fout('publiceren_niet_mogelijk', jsonb_build_object('ontbreekt', to_jsonb(v_mist)));
      end if;
    else
      if coalesce(v_rij.type, '') = 'oud_papier' then
        null;
      elsif v_ev.bezetter_id is null then
        perform intern.fout('eindverantwoordelijke_verplicht', jsonb_build_object('reden', 'leeg'));
      elsif v_telefoon is null then
        perform intern.fout('eindverantwoordelijke_verplicht', jsonb_build_object('reden', 'telefoon'));
      end if;
    end if;
    -- Een gepubliceerde activiteit mag na de opslag niet al geweest zijn: ook niet een afgelopen concept publiceren,
    -- en een gepubliceerde niet naar het verleden verplaatsen.
    if intern.activiteit_einde(v_datum, v_starttijd, v_eindtijd) <= v_nu then
      perform intern.fout('activiteit_niet_open', jsonb_build_object('reden', 'afgelopen'));
    end if;
  end if;

  if p_publiceren then
    update public.activiteiten set status = 'gepubliceerd' where id = v_id;
    insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
    values (v_lid, 'activiteit_gepubliceerd', 'activiteiten', v_id,
            format('%s (%s) gepubliceerd', v_naam, to_char(v_datum, 'DD-MM-YYYY')));
    v_gewijzigd := true; v_zichtbaar := true;
  end if;

  -- De versie: één keer per aanroep die iets wijzigt (bij aanmaken blijft hij 1). bijgewerkt alleen als leden iets zien.
  if v_gewijzigd and not v_nieuw then
    if v_zichtbaar then
      perform set_config('bk.zichtbaar', v_id::text, true);
    end if;
    update public.activiteiten set versie = versie + 1 where id = v_id;
    perform set_config('bk.zichtbaar', '', true);
  end if;

  select versie into v_versie from public.activiteiten where id = v_id;
  return jsonb_build_object('activiteit_id', v_id, 'versie', v_versie, 'plekken', v_plekken);
end
$$;

-- ===== beheeroverzicht: erbij hoeveel van de Raad van Elf komen (daarmee wordt het minimum vergeleken) =====
drop function public.beheeroverzicht();
create function public.beheeroverzicht() returns table (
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
         a.starttijd is null,
         a.eindtijd is null and a.type <> 'oud_papier',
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
         intern.aantal_aanwezigen_raad(a.id),
         a.min_aanwezigen,
         exists (select 1 from public.activiteit_groep ag where ag.activiteit_id = a.id)
    from public.activiteiten a
   where a.eindigt_om > now() and a.status <> 'geannuleerd'
   order by a.begint_om, a.naam;
end
$$;

revoke all on function public.beheeroverzicht() from public, anon;
grant execute on function public.beheeroverzicht() to authenticated;
