-- Databasetests voor migratie 20261223120000: eigen afmeld-deadline voor de aanhang van de Raad en het bestuur.
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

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
select pg_temp.maak('t_aanhang');
select pg_temp.maak('t_raadaanhang');
select pg_temp.maak('t_gewoon');
select set_config('test.aanhang', (select lid::text from pg_temp.gebruikers where naam = 't_aanhang'), false);
select set_config('test.ra', (select lid::text from pg_temp.gebruikers where naam = 't_raadaanhang'), false);
insert into public.lid_groep (lid_id, groep_id)
select current_setting('test.aanhang')::uuid, id from public.groepen where naam = 'Aanhang van RV11 en bestuur';
insert into public.lid_groep (lid_id, groep_id)
select current_setting('test.ra')::uuid, id from public.groepen where naam in ('Aanhang van RV11 en bestuur', 'Raad van Elf');

select is((select aanhang from public.groepen where naam = 'Aanhang van RV11 en bestuur'), true,
  'de groep Dames heet nu Aanhang van RV11 en bestuur en heeft het kenmerk aanhang');
select is((select count(*)::int from public.groepen where naam = 'Dames'), 0, 'de oude naam bestaat niet meer');
select is(intern.in_aanhang(current_setting('test.aanhang')::uuid), true, 'een lid van de aanhang valt eronder');

-- Verstreken deadline voor de aanhang; een tweede activiteit zonder die deadline.
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status, afmeld_deadline_aanhang) values
  ('00000000-0000-4000-8000-0000000000e1', 'T Aanhang voorbij', '2099-06-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd',
   timestamptz '2020-01-01 12:00'),
  ('00000000-0000-4000-8000-0000000000e2', 'T Zonder deadline', '2099-06-02', '19:00', '23:00', 'T Zaal', 'gepubliceerd', null),
  ('00000000-0000-4000-8000-0000000000e3', 'T Aanhang later', '2099-06-03', '19:00', '23:00', 'T Zaal', 'gepubliceerd',
   timestamptz '2099-01-01 12:00'),
  ('00000000-0000-4000-8000-0000000000e5', 'T Iedereen', '2099-06-05', '19:00', '23:00', 'T Zaal', 'gepubliceerd', null);
insert into public.activiteit_groep (activiteit_id, groep_id)
select a.id, g.id
  from (values ('00000000-0000-4000-8000-0000000000e1'::uuid), ('00000000-0000-4000-8000-0000000000e2'::uuid),
               ('00000000-0000-4000-8000-0000000000e3'::uuid)) a(id)
  cross join public.groepen g
 where g.naam in ('Aanhang van RV11 en bestuur', 'Raad van Elf', 'Bestuur');
insert into public.lid_groep (lid_id, groep_id)
select (select lid from pg_temp.gebruikers where naam = 't_gewoon'), id from public.groepen where naam = 'Bestuur';

select pg_temp.als('t_aanhang');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000e1') $$), 'deadline_aanhang',
  'na de eigen deadline kan de aanhang zich niet meer zelf afmelden');
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000e2') $$), 'geen fout',
  'zonder deadline voor de aanhang verandert er niets');
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000e3') $$), 'geen fout',
  'vóór de deadline kan het wel');
reset role;

select pg_temp.als('t_gewoon');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000e1') $$), 'geen fout',
  'een lid buiten de aanhang merkt niets van die deadline');
reset role;

select pg_temp.als('t_raadaanhang');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000e1') $$), 'geen fout',
  'een lid dat ook in de Raad zit, volgt de regels van de Raad');
reset role;

-- Opslaan via activiteit_opslaan (een concept: zonder eindverantwoordelijke).
insert into public.activiteiten (id, naam, datum, status) values
  ('00000000-0000-4000-8000-0000000000e4', 'T Concept', '2099-06-04', 'concept');
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e4',
  '{"afmeld_deadline_aanhang": "2099-05-30T20:00:00+02:00"}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e4'));
reset role;
select is((select afmeld_deadline_aanhang from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e4'),
  timestamptz '2099-05-30T20:00:00+02:00', 'activiteit_opslaan bewaart de deadline voor de aanhang');

-- ===== Eigen schema: bij Iedereen doet wie alleen in de aanhang zit niet mee =====
select is(intern.alleen_aanhang(current_setting('test.aanhang')::uuid), true, 'alleen in de aanhang');
select is(intern.alleen_aanhang(current_setting('test.ra')::uuid), false, 'ook in de Raad: niet alleen aanhang');
select is(intern.lid_mag_zien('00000000-0000-4000-8000-0000000000e5', current_setting('test.aanhang')::uuid), false,
  'een activiteit voor Iedereen ziet de aanhang niet');
select is(intern.lid_mag_zien('00000000-0000-4000-8000-0000000000e3', current_setting('test.aanhang')::uuid), true,
  'met de aanhang bij Voor wie wel');

select * from finish();
rollback;
