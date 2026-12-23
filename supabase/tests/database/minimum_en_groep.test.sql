-- Databasetests voor migratie 20261223100000: het minimum geldt alleen als de Raad tot de doelgroep hoort, en de groep
-- "Prins, adjudant en vorst". Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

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
select pg_temp.maak('t_raadbestuur');
select set_config('test.rb', (select lid::text from pg_temp.gebruikers where naam = 't_raadbestuur'), false);
insert into public.lid_groep (lid_id, groep_id)
select current_setting('test.rb')::uuid, g.id from public.groepen g where g.naam in ('Raad van Elf', 'Bestuur');

-- Een activiteit voor alleen het bestuur, na de deadline, met een minimum dat de Raad nooit haalt.
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status, afmeld_deadline, min_aanwezigen) values
  ('00000000-0000-4000-8000-0000000000d1', 'T Bestuur', '2099-06-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd',
   timestamptz '2020-01-01 12:00', 1000),
  ('00000000-0000-4000-8000-0000000000d2', 'T Bestuur en Raad', '2099-06-02', '19:00', '23:00', 'T Zaal', 'gepubliceerd',
   timestamptz '2020-01-01 12:00', 1000);
insert into public.activiteit_groep (activiteit_id, groep_id)
select '00000000-0000-4000-8000-0000000000d1', id from public.groepen where naam = 'Bestuur';
insert into public.activiteit_groep (activiteit_id, groep_id)
select '00000000-0000-4000-8000-0000000000d2', id from public.groepen where naam in ('Bestuur', 'Raad van Elf');

select is(intern.aantal_aanwezigen_raad('00000000-0000-4000-8000-0000000000d1'), null,
  'zonder de Raad in de doelgroep geldt geen minimum: geen getal om mee te vergelijken');
select ok(intern.aantal_aanwezigen_raad('00000000-0000-4000-8000-0000000000d2') >= 1,
  'met de Raad in de doelgroep telt de Raad wel');

select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select is((select min_aanwezigen from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d1'), null,
  'het beheeroverzicht toont bij een activiteit voor alleen het bestuur geen minimum (dus geen "Te weinig")');
select is((select aanwezigen_raad from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d1'), 0,
  'en geeft dan 0 van de Raad, geen leeg getal');
select is((select min_aanwezigen from public.beheeroverzicht() where activiteit_id = '00000000-0000-4000-8000-0000000000d2'), 1000,
  'met de Raad erbij blijft het minimum staan');
reset role;

select pg_temp.als('t_raadbestuur');
set local role authenticated;
select is(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000d1') $$), 'geen fout',
  'een raadslid in het bestuur kan zich na de deadline afmelden voor een activiteit van alleen het bestuur');
select alike(public.t_rz($$ select public.meld_af('00000000-0000-4000-8000-0000000000d2') $$), 'onder_ondergrens%',
  'maar niet als de Raad tot de doelgroep hoort en het minimum niet gehaald wordt');
reset role;

-- ===== De groep Prins, adjudant en vorst =====
select is((select array_agg(naam order by volgorde) from public.groepen
            where vereniging_id = 'b3a17e00-0000-4000-8000-000000000001'),
  array['Bestuur', 'Raad van Elf', 'Aanhang van RV11 en bestuur', 'Prins, adjudant en vorst', 'Overige leden'],
  'de groep Prins, adjudant en vorst bestaat, vóór Overige leden');

select * from finish();
rollback;
