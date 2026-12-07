-- Databasetests voor het wijzigen van de indeling van een afgelopen activiteit (migratie 20261207180000). Draaien met: npm run test:db.
-- Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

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
select pg_temp.maak('t_lid');

insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Geweest', '2020-01-01', '20:00', '23:00', 'De Kuus', 'gepubliceerd');

create function public.t_indeling(p_regels jsonb) returns text
language sql
as $$
  select public.t_rz(format($f$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000f1', '{}'::jsonb, %L::jsonb, false,
    (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000f1')) $f$, p_regels::text))
$$;
grant execute on function public.t_indeling(jsonb) to authenticated;

select set_config('test.lid', (select lid::text from pg_temp.gebruikers where naam = 't_lid'), false);
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;

select is(public.t_indeling(jsonb_build_array(jsonb_build_object('handeling', 'toewijzen',
  'rol_slot_id', (select id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000f1' and rol_type = 'bob'),
  'lid_id', current_setting('test.lid')::uuid, 'verwachte_bezetter', null))), 'geen fout',
  'een afgelopen activiteit: de indeling mag nog wel (BOB invullen)');
select is((select bezetter_id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000f1' and rol_type = 'bob'),
  current_setting('test.lid')::uuid, 'en het lid staat op de plek');
select is(public.t_indeling(jsonb_build_array(jsonb_build_object('handeling', 'leegmaken',
  'rol_slot_id', (select id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000f1' and rol_type = 'bob'),
  'verwachte_bezetter', current_setting('test.lid')::uuid))), 'geen fout',
  'en de plek weer leegmaken');
select is(public.t_indeling(jsonb_build_array(jsonb_build_object('handeling', 'plek_toevoegen', 'rol_type', 'tapper', 'tijdelijk_id', 'n1'))),
  'geen fout', 'en een plek toevoegen');

-- De velden en publiceren blijven dicht.
select alike(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000f1', '{"notitie": "x"}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000f1')) $$), 'activiteit_niet_open',
  'een veld wijzigen van een afgelopen activiteit kan niet');
select alike(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000f1', '{}'::jsonb, '[]'::jsonb, true,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000f1')) $$), 'activiteit_niet_open',
  'en publiceren ook niet');
select is((select notitie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000f1'), null, 'de notitie is niet veranderd');
reset role;

select * from finish();
rollback;
