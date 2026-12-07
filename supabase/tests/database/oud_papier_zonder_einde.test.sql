-- Databasetests voor het publiceren van oud papier zonder eindtijd en eindverantwoordelijke (migratie 20261207160000). Draaien met: npm run test:db.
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

insert into public.activiteiten (id, naam, datum, starttijd, locatie, type, status) values
  ('00000000-0000-4000-8000-0000000000d1', 'T Oud papier', date '2099-07-03', '09:00', 'T Kesselke', 'oud_papier', 'concept'),
  ('00000000-0000-4000-8000-0000000000d2', 'T Bal', date '2099-07-04', '09:00', 'T Zaal', 'seizoen', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, volgorde) values
  ('00000000-0000-4000-8000-0000000000d1', 'eindverantwoordelijke', 0),
  ('00000000-0000-4000-8000-0000000000d2', 'eindverantwoordelijke', 0);

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;

-- Een gewone activiteit zonder eindtijd en eindverantwoordelijke kan niet worden gepubliceerd (R21).
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000d2', '{}'::jsonb, '[]'::jsonb, true,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000d2')) $$), 'publiceren_niet_mogelijk', 'een gewone activiteit heeft nog een eindtijd en eindverantwoordelijke nodig');

-- Het beheeroverzicht meldt dat alleen voor de gewone activiteit.
select is((select eindtijd_ontbreekt from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d1'), false, 'oud papier mist geen eindtijd');
select is((select eindverantwoordelijke_ontbreekt from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d1'), false, 'en geen eindverantwoordelijke');
select is((select eindtijd_ontbreekt and eindverantwoordelijke_ontbreekt from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d2'), true, 'maar de gewone activiteit wel');

-- Oud papier met alleen een starttijd en een locatie kan wel worden gepubliceerd.
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000d1', '{}'::jsonb, '[]'::jsonb, true,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000d1')) $$), 'geen fout', 'oud papier is te publiceren zonder eindtijd en eindverantwoordelijke');
reset role;

select * from finish();
rollback;
