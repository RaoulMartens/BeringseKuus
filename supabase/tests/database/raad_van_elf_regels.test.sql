-- Databasetests voor de regels van de Raad van Elf (migratie 20261208120000): drankhaler, minimum aanwezig en maximaal 5 afmeldingen.
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

-- Deze test gebruikt de groep van de aanhang als gewone groep; het eigen schema van de aanhang (20261223120000) staat hier uit.
update public.groepen set aanhang = false where naam = 'Aanhang van RV11 en bestuur';

-- ===== Hulpen (alleen in deze transactie) =====
create temp table gebruikers (naam text primary key, uid uuid not null, lid uuid);

create function pg_temp.maak(p_naam text, p_admin boolean default false) returns void
language plpgsql
as $$
declare
  v_uid uuid := gen_random_uuid();
  v_lid uuid;
begin
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_naam || '@example.com', now(), now());
  insert into public.leden (auth_user_id, voornaam, achternaam, type) values (v_uid, p_naam, 'Test', 'lid')
  returning id into v_lid;
  insert into public.leden_prive (lid_id, email, is_admin, beheerder_sinds)
  values (v_lid, p_naam || '@example.com', p_admin, case when p_admin then timestamptz '2026-06-01' end);
  if p_admin then
    insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at)
    values (gen_random_uuid(), v_uid, 'totp', 'verified', timestamptz '2026-05-01', timestamptz '2026-05-01');
  end if;
  insert into pg_temp.gebruikers values (p_naam, v_uid, v_lid);
end
$$;

create function pg_temp.als(p_naam text, p_aal text default 'aal1') returns void
language sql
as $$
  select set_config('request.jwt.claims',
    (json_build_object('sub', (select uid from pg_temp.gebruikers where naam = p_naam),
                       'role', 'authenticated', 'aal', p_aal)::jsonb
     || jsonb_build_object('amr',
          jsonb_build_array(jsonb_build_object('method', 'otp', 'timestamp', extract(epoch from now())::bigint))
          || case when p_aal = 'aal2'
                  then jsonb_build_array(jsonb_build_object('method', 'totp',
                         'timestamp', extract(epoch from now() - interval '1 minute')::bigint))
                  else '[]'::jsonb end))::text, true)
$$;

-- De foutcode van een aanroep als tekst ("geen fout" als het lukt).
create function public.t_rz(p_sql text) returns text
language plpgsql
as $$
declare v_msg text;
begin
  execute p_sql;
  return 'geen fout';
exception when others then
  get stacked diagnostics v_msg = message_text;
  return v_msg;
end
$$;
grant execute on function public.t_rz(text) to authenticated;


select pg_temp.maak('t_beheer', true);
select pg_temp.maak('t_raad1');
select pg_temp.maak('t_raad2');
select pg_temp.maak('t_dame');
select set_config('test.raad1', (select lid::text from pg_temp.gebruikers where naam = 't_raad1'), false);
select set_config('test.raad2', (select lid::text from pg_temp.gebruikers where naam = 't_raad2'), false);
select set_config('test.dame', (select lid::text from pg_temp.gebruikers where naam = 't_dame'), false);

insert into public.lid_groep (lid_id, groep_id)
select current_setting(v.k)::uuid, g.id
  from (values ('test.raad1', 'Raad van Elf'), ('test.raad2', 'Raad van Elf'), ('test.dame', 'Aanhang van RV11 en bestuur')) v(k, naam)
  join public.groepen g on g.naam = v.naam;

-- ===== Wie onder de regels valt =====
select is(intern.in_bezettingsgroep(current_setting('test.raad1')::uuid), true, 'een lid van de Raad van Elf valt onder de regels');
select is(intern.in_bezettingsgroep(current_setting('test.dame')::uuid), false, 'een lid van Dames niet');

-- ===== Minimaal aanwezig: alleen de Raad =====
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status, afmeld_deadline) values
  ('00000000-0000-4000-8000-0000000000a1', 'T Minimum', '2099-06-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd', timestamptz '2020-01-01 12:00');
select set_config('test.n', intern.aantal_aanwezigen_raad('00000000-0000-4000-8000-0000000000a1')::text, true);
update public.activiteiten set min_aanwezigen = current_setting('test.n')::int where id = '00000000-0000-4000-8000-0000000000a1';

select pg_temp.als('t_dame');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000a1') $$), 'geen fout',
  'Dames kunnen zich afmelden, ook na de deadline en op het minimum: het minimum geldt alleen voor de Raad');
reset role;
select pg_temp.als('t_raad1');
set local role authenticated;
select alike(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000a1') $$), 'onder_ondergrens%',
  'een lid van de Raad kan zich na de deadline niet afmelden als dan het minimum niet meer gehaald wordt');
reset role;
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select is((select aanwezigen_raad from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000a1'),
  current_setting('test.n')::int, 'het beheeroverzicht geeft erbij hoeveel van de Raad komen');
reset role;

-- ===== Maximaal 5 afmeldingen per seizoen =====
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status)
select ('00000000-0000-4000-8000-0000000000b' || g)::uuid, 'T Limiet ' || g, date '2099-07-01' + g, '19:00', '23:00', 'T Zaal', 'gepubliceerd'
  from generate_series(1, 6) g;
insert into public.afmeldingen (activiteit_id, lid_id)
select ('00000000-0000-4000-8000-0000000000b' || g)::uuid, current_setting('test.raad2')::uuid from generate_series(1, 4) g;
insert into public.afmeldingen (activiteit_id, lid_id)
select ('00000000-0000-4000-8000-0000000000b' || g)::uuid, current_setting('test.dame')::uuid from generate_series(1, 5) g;

select pg_temp.als('t_raad2');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000b5') $$), 'geen fout',
  'de vijfde afmelding van een lid van de Raad mag nog');
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000b6') $$), 'afmeldlimiet',
  'de zesde niet: daarna contact opnemen');
reset role;
select pg_temp.als('t_dame');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000b6') $$), 'geen fout',
  'voor Dames geldt geen limiet');
reset role;
-- Een afmelding door overname (iemand anders nam de dienst over) telt niet mee.
insert into public.afmeldingen (activiteit_id, lid_id, door_overname)
select ('00000000-0000-4000-8000-0000000000b' || g)::uuid, current_setting('test.raad1')::uuid, true from generate_series(1, 5) g;
select pg_temp.als('t_raad1');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000b6') $$), 'geen fout',
  'afmeldingen door overname tellen niet mee voor de limiet');
reset role;

-- ===== Drankhaler: alleen de Raad =====
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000c1', 'T Drank', '2099-08-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde) values
  ('00000000-0000-4000-8000-0000000000c1', 'drankhaler', current_setting('test.raad1')::uuid, 1),
  ('00000000-0000-4000-8000-0000000000c1', 'drankhaler', null, 2);
select set_config('test.slot1', (select id::text from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000c1' and volgorde = 1), true);
select set_config('test.slot2', (select id::text from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000c1' and volgorde = 2), true);

select pg_temp.als('t_raad1');
set local role authenticated;
select is(public.t_rz($$ select public.ruil_dienst(current_setting('test.slot1')::uuid, current_setting('test.dame')::uuid) $$),
  'drankhaler_geen_raadslid', 'een drankhaler-dienst geef je niet aan iemand buiten de Raad');
select is((select reden from public.beschikbare_vervangers('00000000-0000-4000-8000-0000000000c1') where lid_id = current_setting('test.dame')::uuid),
  'geen_raadslid', 'de vervangerslijst zegt waarom');
select is((select beschikbaar from public.beschikbare_vervangers('00000000-0000-4000-8000-0000000000c1') where lid_id = current_setting('test.raad2')::uuid),
  true, 'een ander lid van de Raad is wel te kiezen');
select is(public.t_rz($$ select public.ruil_dienst(current_setting('test.slot1')::uuid, current_setting('test.raad2')::uuid) $$), 'geen fout',
  'aan een lid van de Raad kan het wel');
reset role;

insert into public.activiteiten (id, naam, datum, status) values
  ('00000000-0000-4000-8000-0000000000c2', 'T Drank concept', '2099-08-02', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde) values
  ('00000000-0000-4000-8000-0000000000c2', 'drankhaler', null, 1);
select set_config('test.slot3', (select id::text from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000c2' and rol_type = 'drankhaler'), true);

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select alike(public.t_rz(format($f$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000c2', '{}'::jsonb, %L::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000c2')) $f$,
  jsonb_build_array(jsonb_build_object('handeling', 'toewijzen', 'rol_slot_id', current_setting('test.slot3'),
    'lid_id', current_setting('test.dame'), 'verwachte_bezetter', null))::text)),
  'drankhaler_geen_raadslid', 'indelen: iemand buiten de Raad op een drankhaler-plek kan niet');
select is(public.t_rz(format($f$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000c2', '{}'::jsonb, %L::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000c2')) $f$,
  jsonb_build_array(jsonb_build_object('handeling', 'toewijzen', 'rol_slot_id', current_setting('test.slot3'),
    'lid_id', current_setting('test.raad1'), 'verwachte_bezetter', null))::text)),
  'geen fout', 'iemand van de Raad wel');
reset role;

select * from finish();
rollback;
