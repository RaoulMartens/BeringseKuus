-- Databasetests voor "Geen vaste tijd" (migratie 20261211100000): zonder tijden opslaan en publiceren. Draaien met: npm run test:db.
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
update public.leden_prive set telefoon = '0612345678' where lid_id = (select lid from pg_temp.gebruikers where naam = 't_beheer');

insert into public.activiteiten (id, naam, datum, verzameltijd, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000e1', 'T Donateurskaarten', date '2099-07-03', '18:30', '19:00', '21:00', 'T Beringe', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, volgorde, bezetter_id) values
  ('00000000-0000-4000-8000-0000000000e1', 'eindverantwoordelijke', 0, (select lid from pg_temp.gebruikers where naam = 't_beheer'));

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;

-- Alleen true of false.
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{"geen_vaste_tijd": "ja"}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'veld_ongeldig', 'geen_vaste_tijd moet waar of onwaar zijn');

-- Geen vaste tijd aanzetten wist de tijden, ook als ze tegelijk worden meegestuurd.
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{"geen_vaste_tijd": true, "starttijd": "20:00"}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'geen fout', 'opslaan met geen vaste tijd lukt');
select is((select row(geen_vaste_tijd, verzameltijd, starttijd, eindtijd)::text from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1'),
  '(t,,,)', 'de vlag staat aan en de tijden zijn leeg');

-- Het beheeroverzicht vraagt dan niet om tijden.
select is((select starttijd_ontbreekt or eindtijd_ontbreekt from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000e1'), false, 'zonder vaste tijd ontbreekt er geen tijd');

-- Publiceren kan zonder tijden.
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{}'::jsonb, '[]'::jsonb, true,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'geen fout', 'publiceren zonder tijden lukt met geen vaste tijd');

-- Het vinkje weer uit bij een gepubliceerde activiteit: dan zijn de tijden weer verplicht.
select is(public.t_rz($$ select public.activiteit_opslaan('00000000-0000-4000-8000-0000000000e1', '{"geen_vaste_tijd": false}'::jsonb, '[]'::jsonb, false,
  (select versie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000e1')) $$), 'veld_ontbreekt', 'zonder vinkje moeten de tijden er weer zijn');
reset role;

-- De tabel zelf staat geen tijden toe naast de vlag.
select throws_ok($$ update public.activiteiten set starttijd = '20:00' where id = '00000000-0000-4000-8000-0000000000e1' $$,
  '23514', null, 'geen vaste tijd en een starttijd gaan niet samen');

select * from finish();
rollback;
