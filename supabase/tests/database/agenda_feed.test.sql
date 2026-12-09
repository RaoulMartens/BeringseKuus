-- Databasetests voor de agenda-feed (migratie 20261209120000, UC-008, R24).
-- Draaien met: npm run test:db. Alleen eigen namen ("t_...").

begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

create temp table gebruikers (naam text primary key, uid uuid not null, lid uuid);

create function pg_temp.maak(p_naam text) returns void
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
  insert into public.leden_prive (lid_id, email) values (v_lid, p_naam || '@example.com');
  insert into pg_temp.gebruikers values (p_naam, v_uid, v_lid);
end
$$;

create function pg_temp.als(p_naam text) returns void
language sql
as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', (select uid from pg_temp.gebruikers where naam = p_naam), 'role', 'authenticated',
                      'aal', 'aal1')::text, true)
$$;

select pg_temp.maak('t_lid');
select pg_temp.maak('t_ander');
select set_config('test.lid', (select lid::text from pg_temp.gebruikers where naam = 't_lid'), false);

insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, verzameltijd, status) values
  ('00000000-0000-4000-8000-0000000000a1', 'T Komt', '2099-01-15', '20:11', '01:11', 'T Zaal', '19:30', 'gepubliceerd'),
  ('00000000-0000-4000-8000-0000000000a2', 'T Afgemeld', '2099-01-16', '20:00', '23:00', 'T Zaal', null, 'gepubliceerd'),
  ('00000000-0000-4000-8000-0000000000a3', 'T Concept', '2099-01-17', '20:00', '23:00', 'T Zaal', null, 'concept'),
  ('00000000-0000-4000-8000-0000000000a4', 'T Dienst', '2099-01-18', '20:00', '23:00', 'T Zaal', null, 'gepubliceerd');
insert into public.afmeldingen (activiteit_id, lid_id) values ('00000000-0000-4000-8000-0000000000a2', current_setting('test.lid')::uuid);
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id)
values ('00000000-0000-4000-8000-0000000000a4', 'tapper', current_setting('test.lid')::uuid);

-- ===== Rechten =====
select ok(not has_table_privilege('authenticated', 'public.agenda_koppelingen', 'select'),
  'een lid leest de tabel met tokens niet rechtstreeks (ook een beheerder niet)');
select ok(has_function_privilege('anon', 'public.agenda_feed(text, boolean)', 'execute'),
  'de agenda-app (zonder sessie) mag de feed ophalen');
select ok(not has_function_privilege('anon', 'public.agenda_koppeling()', 'execute'),
  'zonder sessie geen token opvragen');

-- ===== Token maken en ophalen =====
select pg_temp.als('t_lid');
set local role authenticated;
select set_config('test.token', public.agenda_koppeling() ->> 'token', false);
select is(public.agenda_koppeling() ->> 'token', current_setting('test.token'), 'het token blijft hetzelfde bij opnieuw openen');
select ok(current_setting('test.token') ~ '^[a-f0-9]{64}$', 'het token is 64 willekeurige tekens');
select is(public.agenda_koppeling() ->> 'aantal_diensten', '1', 'het aantal komende diensten (niet afgemeld, geen concept)');
select ok((public.agenda_koppeling() ->> 'aantal_alles')::int >= 2, 'alle komende activiteiten tellen mee bij alles');
select is(public.agenda_koppeling() -> 'alleen_diensten', 'null'::jsonb, 'nog niets opgehaald: geen keuze bekend');
reset role;

-- ===== De feed =====
set local role anon;
select is(public.agenda_feed('onbekend-onbekend-onbekend-onbekend-1234'), '{"gevonden": false}'::jsonb,
  'een onbekend token geeft niets prijs');
select is((select array_agg(e ->> 'naam' order by e ->> 'naam')
             from jsonb_array_elements(public.agenda_feed(current_setting('test.token')) -> 'activiteiten') e
            where e ->> 'naam' like 'T %'),
  array['T Dienst', 'T Komt'], 'alleen gepubliceerd en niet afgemeld (R24)');
select is((select e ->> 'begin' || ' ' || (e ->> 'einde')
             from jsonb_array_elements(public.agenda_feed(current_setting('test.token')) -> 'activiteiten') e
            where e ->> 'naam' = 'T Komt'),
  '2099-01-15T19:30 2099-01-16T01:11', 'begint bij het verzamelen, eindigt na middernacht op de volgende dag');
select is((select array_agg(e ->> 'naam')
             from jsonb_array_elements(public.agenda_feed(current_setting('test.token'), true) -> 'activiteiten') e
            where e ->> 'naam' like 'T %'),
  array['T Dienst'], 'alleen mijn diensten');
select is((select e -> 'rollen'
             from jsonb_array_elements(public.agenda_feed(current_setting('test.token')) -> 'activiteiten') e
            where e ->> 'naam' = 'T Dienst'),
  '["Tapper"]'::jsonb, 'je eigen dienst staat erbij');
reset role;
select isnt((select laatst_opgehaald from public.agenda_koppelingen where lid_id = current_setting('test.lid')::uuid), null,
  'het ophalen is vastgelegd (pas dan "gekoppeld")');
select is((select alleen_diensten from public.agenda_koppelingen where lid_id = current_setting('test.lid')::uuid), false,
  'de laatst opgehaalde keuze is vastgelegd (hier: alles)');

-- ===== Nieuwe link =====
select pg_temp.als('t_lid');
set local role authenticated;
select public.agenda_token_vernieuwen();
reset role;
set local role anon;
select is(public.agenda_feed(current_setting('test.token')), '{"gevonden": false}'::jsonb, 'na een nieuwe link werkt de oude niet meer');
reset role;

select * from finish();
rollback;
