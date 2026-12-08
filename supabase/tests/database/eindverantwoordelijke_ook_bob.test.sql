-- Databasetests voor de uitzondering op dubbelboeking (migratie 20261208140000): een eindverantwoordelijke mag ook BOB of bonnenkassa zijn.
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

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

select pg_temp.maak('t_a');
select pg_temp.maak('t_b');
select pg_temp.maak('t_c');
select pg_temp.maak('t_d');
select set_config('test.a', (select lid::text from pg_temp.gebruikers where naam = 't_a'), false);
select set_config('test.b', (select lid::text from pg_temp.gebruikers where naam = 't_b'), false);
select set_config('test.c', (select lid::text from pg_temp.gebruikers where naam = 't_c'), false);
select set_config('test.d', (select lid::text from pg_temp.gebruikers where naam = 't_d'), false);

insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000c1', 'T EV en BOB', '2099-08-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id) values
  ('00000000-0000-4000-8000-0000000000c1', 'eindverantwoordelijke', current_setting('test.a')::uuid),
  ('00000000-0000-4000-8000-0000000000c1', 'bonnenkassa', current_setting('test.a')::uuid),
  ('00000000-0000-4000-8000-0000000000c1', 'bonnenkassa', current_setting('test.c')::uuid);
set constraints public.geen_dubbelboeking immediate;

-- ===== De toets =====
select is(intern.dubbele_bezetters('00000000-0000-4000-8000-0000000000c1'), '{}'::uuid[],
  'een eindverantwoordelijke die ook bonnenkassa is, staat niet dubbel');
select is(intern.mag_erbij('00000000-0000-4000-8000-0000000000c1', current_setting('test.b')::uuid, 'tapper'), true,
  'wie nog geen plek heeft, mag overal bij');
select is(intern.mag_erbij('00000000-0000-4000-8000-0000000000c1', current_setting('test.c')::uuid, 'bob'), false,
  'wie al bonnenkassa is, mag er geen BOB bij');

-- Een tweede activiteit: eindverantwoordelijke zonder andere plek.
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000c2', 'T Alleen EV', '2099-08-02', '19:00', '23:00', 'T Zaal', 'gepubliceerd');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id)
values ('00000000-0000-4000-8000-0000000000c2', 'eindverantwoordelijke', current_setting('test.b')::uuid);
select is(intern.mag_erbij('00000000-0000-4000-8000-0000000000c2', current_setting('test.b')::uuid, 'tapper'), false,
  'een eindverantwoordelijke mag er geen tapper-plek bij (alleen BOB of bonnenkassa)');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id)
values ('00000000-0000-4000-8000-0000000000c2', 'tapper', current_setting('test.b')::uuid);
select is(intern.dubbele_bezetters('00000000-0000-4000-8000-0000000000c2'), array[current_setting('test.b')::uuid],
  'eindverantwoordelijke en tapper in één lid: dubbel (de database laat het door, de toets niet)');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id)
values ('00000000-0000-4000-8000-0000000000c1', 'tapper', current_setting('test.b')::uuid);

-- ===== Het vangnet: twee gewone plekken blijven verboden =====
select throws_ok(
  $$ insert into public.rol_slots (activiteit_id, rol_type, bezetter_id)
     values ('00000000-0000-4000-8000-0000000000c1', 'ober', current_setting('test.b')::uuid) $$,
  '23P01', null, 'twee gewone plekken voor één lid: de database weigert nog steeds (R6)');

-- ===== Overdragen van de bonnenkassa door een eindverantwoordelijke =====
select set_config('test.slot', (select id::text from public.rol_slots
  where activiteit_id = '00000000-0000-4000-8000-0000000000c1' and rol_type = 'bonnenkassa'
    and bezetter_id = current_setting('test.a')::uuid), false);
select pg_temp.als('t_a');
set local role authenticated;
select alike(public.t_rz(format($f$ select public.ruil_dienst(%L, %L) $f$, current_setting('test.slot'), current_setting('test.b'))),
  'dubbelboeking%', 'overdragen aan wie al een gewone plek heeft: dubbelboeking');
reset role;
select pg_temp.als('t_a');
set local role authenticated;
select alike(public.t_rz(format($f$ select public.ruil_dienst(%L, %L) $f$, current_setting('test.slot'), current_setting('test.c'))),
  'dubbelboeking%', 'overdragen aan wie al bonnenkassa is: dubbelboeking');
reset role;
select pg_temp.als('t_a');
set local role authenticated;
select is(public.t_rz(format($f$ select public.ruil_dienst(%L, %L) $f$, current_setting('test.slot'), current_setting('test.d'))),
  'geen fout', 'de eindverantwoordelijke draagt zijn bonnenkassa over aan een lid zonder plek en blijft eindverantwoordelijke');
reset role;
select is((select count(*)::int from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000c1'
            and bezetter_id = current_setting('test.a')::uuid and rol_type = 'eindverantwoordelijke'), 1,
  'hij staat nog als eindverantwoordelijke');

select * from finish();
rollback;
