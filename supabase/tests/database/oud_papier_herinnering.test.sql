-- Databasetests voor migratie 20261223130000: de herinnering voor oud papier, hooguit één keer per lid per activiteit.
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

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



select pg_temp.maak('t_een');
select pg_temp.maak('t_twee');
select pg_temp.maak('t_afgemeld');
select pg_temp.maak('t_beheer');
update public.leden set alleen_beheer = true where id = (select lid from pg_temp.gebruikers where naam = 't_beheer');
select set_config('test.dag', ((now() at time zone 'Europe/Amsterdam')::date + 5)::text, false);

-- Over vijf dagen: een gepubliceerde actie (met iedereen erop), een concept, en een gepubliceerde actie op een andere dag.
insert into public.activiteiten (id, naam, datum, verzameltijd, starttijd, eindtijd, locatie, type, status) values
  ('00000000-0000-4000-8000-0000000000a1', 'T Oud papier', current_setting('test.dag')::date, '13:00', '13:00', '17:00', 'T Kesselke',
   'oud_papier', 'gepubliceerd'),
  ('00000000-0000-4000-8000-0000000000a2', 'T Oud papier concept', current_setting('test.dag')::date, '09:00', '09:00', '12:00',
   'T Kesselke', 'oud_papier', 'concept'),
  ('00000000-0000-4000-8000-0000000000a3', 'T Oud papier later', current_setting('test.dag')::date + 1, '09:00', '09:00', '12:00',
   'T Kesselke', 'oud_papier', 'gepubliceerd');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde)
select a.id, 'werker', g.lid, row_number() over (partition by a.id order by g.naam)
  from (values ('00000000-0000-4000-8000-0000000000a1'::uuid), ('00000000-0000-4000-8000-0000000000a2'::uuid),
               ('00000000-0000-4000-8000-0000000000a3'::uuid)) a(id)
  cross join pg_temp.gebruikers g;
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde)
values ('00000000-0000-4000-8000-0000000000a1', 'werker', null, 9);
insert into public.afmeldingen (activiteit_id, lid_id)
select '00000000-0000-4000-8000-0000000000a1', lid from pg_temp.gebruikers where naam = 't_afgemeld';

select is((select count(*)::int from public.oud_papier_herinneringen_voorbeeld(5) where activiteit_id = '00000000-0000-4000-8000-0000000000a1'), 2,
  'voorbeeld: alleen de twee leden die op de gepubliceerde actie staan, niet afgemeld en geen beheeraccount');
select is((select count(*)::int from public.oud_papier_herinneringen_voorbeeld(5)
            where activiteit_id in ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a3')), 0,
  'voorbeeld: geen concept en geen andere dag');
select is((select count(*)::int from public.oud_papier_herinneringen), 0, 'voorbeeld legt niets vast');
select is((select tijd from public.oud_papier_herinneringen_voorbeeld(5) where activiteit_id = '00000000-0000-4000-8000-0000000000a1' limit 1),
  time '13:00', 'de verzameltijd gaat mee');

select is((select count(*)::int from public.oud_papier_herinneringen_claimen(5) where activiteit_id = '00000000-0000-4000-8000-0000000000a1'), 2,
  'claimen geeft de twee leden terug');
select is((select count(*)::int from public.oud_papier_herinneringen where status = 'bezig'
            and activiteit_id = '00000000-0000-4000-8000-0000000000a1'), 2, 'en legt ze vast');
select is((select count(*)::int from public.oud_papier_herinneringen_claimen(5) where activiteit_id = '00000000-0000-4000-8000-0000000000a1'), 0,
  'een tweede keer claimen geeft niemand meer: nooit twee herinneringen');

-- Alleen de taken-Worker (service_role) mag erbij.
select is(has_function_privilege('authenticated', 'public.oud_papier_herinneringen_claimen(int)', 'execute'), false,
  'een ingelogd lid kan niet claimen');
select is(has_table_privilege('authenticated', 'public.oud_papier_herinneringen', 'select'), false,
  'en de tabel niet lezen');

select * from finish();
rollback;
