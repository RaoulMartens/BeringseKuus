-- Databasetests voor het de vaste BOB-plek (migratie 20261207170000). Draaien met: npm run test:db.
-- Alleen eigen namen ("t_...").


begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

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

-- Elke nieuwe activiteit krijgt een BOB-plek, behalve oud papier.
insert into public.activiteiten (id, naam, datum, type) values
  ('00000000-0000-4000-8000-0000000000e1', 'T Bal', date '2099-07-03', 'seizoen'),
  ('00000000-0000-4000-8000-0000000000e2', 'T Oud papier', date '2099-07-04', 'oud_papier');
select is((select count(*)::int from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000e1' and rol_type = 'bob'), 1, 'een nieuwe activiteit heeft één BOB-plek');
select is((select count(*)::int from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000e2' and rol_type = 'bob'), 0, 'oud papier heeft geen BOB-plek');

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select alike(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{}'::jsonb,
  '[{"handeling": "plek_toevoegen", "rol_type": "bob", "tijdelijk_id": "n1"}]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'niet_ondersteund%', 'een tweede BOB-plek toevoegen kan niet');
select alike(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{}'::jsonb,
  jsonb_build_array(jsonb_build_object('handeling', 'plek_weghalen', 'rol_slot_id',
    (select id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000e1' and rol_type = 'bob'))), false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'niet_ondersteund%', 'de laatste BOB-plek weghalen kan niet');
select is((select count(*)::int from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000e1' and rol_type = 'bob'), 1, 'en de BOB-plek staat er nog');
reset role;

select * from finish();
rollback;
