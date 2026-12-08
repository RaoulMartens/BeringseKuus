-- Databasetests voor de vlag "extern" op een activiteit (migratie 20261209100000): zetten, wijzigen en een ongeldige waarde.
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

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

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select is(public.t_rz($f$ select public.activiteit_opslaan(null, '{"naam": "T Receptie", "datum": "2099-09-01", "extern": true}'::jsonb) $f$),
  'geen fout', 'een externe bijeenkomst aanmaken lukt');
select is(public.t_rz($f$ select public.activiteit_opslaan(null, '{"naam": "T Gewoon", "datum": "2099-09-02"}'::jsonb) $f$),
  'geen fout', 'een gewone activiteit aanmaken lukt');
select alike(public.t_rz($f$ select public.activiteit_opslaan(null, '{"naam": "T Fout", "datum": "2099-09-03", "extern": "ja"}'::jsonb) $f$),
  'veld_ongeldig%', 'extern moet waar of onwaar zijn');
reset role;

select is((select array_agg(naam || ':' || extern::text order by naam) from public.activiteiten where naam like 'T %'),
  array['T Gewoon:false', 'T Receptie:true'], 'de vlag staat goed; zonder vlag is de activiteit niet extern');

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select public.activiteit_opslaan((select id from public.activiteiten where naam = 'T Receptie'), '{"extern": false}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where naam = 'T Receptie'));
reset role;
select is((select extern from public.activiteiten where naam = 'T Receptie'), false, 'de vlag is weer uit te zetten');

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select is((select count(*)::int from public.activiteiten where naam = 'T Receptie' and extern = false), 1,
  'een beheerder kan de kolom extern lezen (leesrechten per kolom)');
reset role;

select * from finish();
rollback;
