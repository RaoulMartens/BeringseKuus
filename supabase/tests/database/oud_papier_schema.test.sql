-- Databasetests voor het oud papier-schema importeren (migratie 20261207120000): rechten, de proef, namen zoeken, externe helpers en alles of niets. Draaien met: npm run test:db.
-- Alleen eigen namen ("T ...").


begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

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

-- De foutcode van een aanroep als tekst ("geen fout" als het lukt), en het detail van de laatste fout.
create function public.t_rz(p_sql text) returns text
language plpgsql
as $$
declare v_msg text; v_detail text;
begin
  execute p_sql;
  perform set_config('test.detail', '', true);
  return 'geen fout';
exception when others then
  get stacked diagnostics v_msg = message_text, v_detail = pg_exception_detail;
  perform set_config('test.detail', coalesce(v_detail, ''), true);
  return v_msg;
end
$$;
grant execute on function public.t_rz(text) to authenticated;

select pg_temp.maak('t_beheer', true);
select pg_temp.maak('t_lid');
select set_config('test.lid', (select lid::text from pg_temp.gebruikers where naam = 't_lid'), true);

-- Een bekende oud-papierdag in de toekomst, en geen andere in deze test.
delete from public.activiteiten where type = 'oud_papier';
delete from public.oud_papier_aangemaakt;
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, type, status)
values ('00000000-0000-4000-8000-0000000000a1', 'Oud papier', date '2099-06-06', '09:00', '12:00', 'T Kesselke', 'oud_papier', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, volgorde) values ('00000000-0000-4000-8000-0000000000a1', 'eindverantwoordelijke', 0);
-- Een externe helper die er al is.
insert into public.leden (id, voornaam, achternaam, type) values ('00000000-0000-4000-8000-0000000000a2', 'T Bekende', 'Helper', 'extern');

select set_config('test.regels', jsonb_build_array(
  jsonb_build_object('regel', 4, 'datum', '2099-06-06', 'voornaam', 'T_LID', 'achternaam', 'Test'),
  jsonb_build_object('regel', 5, 'datum', '2099-06-06', 'voornaam', '  t bekende ', 'achternaam', 'HELPER'),
  jsonb_build_object('regel', 6, 'datum', '2099-06-06', 'voornaam', 'T Nieuw', 'achternaam', 'Naam'),
  jsonb_build_object('regel', 7, 'datum', '2099-07-04', 'voornaam', 'T Nieuw', 'achternaam', 'Naam'),
  jsonb_build_object('regel', 8, 'datum', '2099-06-06', 'voornaam', 'T Nieuw', 'achternaam', 'Naam'),
  jsonb_build_object('regel', 9, 'datum', '2000-01-01', 'voornaam', 'T Oud', 'achternaam', 'Verleden')
)::text, true);

-- ===== 1. Wie het mag =====
select pg_temp.als('t_lid', 'aal2');
set local role authenticated;
select is(public.t_rz($$ select public.oud_papier_schema_importeren(current_setting('test.regels')::jsonb) $$), 'geen_admin', 'een gewoon lid importeert niets');
reset role;

-- ===== 2. De proef =====
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select set_config('test.proef', public.oud_papier_schema_importeren(current_setting('test.regels')::jsonb)::text, true);
reset role;
select is((select array_agg(r ->> 'status' order by (r ->> 'regel')::int) from jsonb_array_elements(current_setting('test.proef')::jsonb -> 'regels') r),
  array['toevoegen', 'toevoegen', 'nieuwe_helper', 'nieuwe_helper', 'dubbel', 'verleden'],
  'lid en bekende helper (hoofdletters en spaties tellen niet), een nieuwe naam, dezelfde naam op een andere dag, dubbel en een dag in het verleden');
select is((current_setting('test.proef')::jsonb ->> 'toevoegen')::int, 4, 'vier indelingen');
select is((select count(*)::int from public.leden where voornaam = 'T Nieuw'), 0, 'een proef maakt niemand aan');
select is((select count(*)::int from public.activiteiten where datum = date '2099-07-04'), 0, 'en geen activiteit');

-- ===== 3. Indelen =====
set local role authenticated;
select public.oud_papier_schema_importeren(current_setting('test.regels')::jsonb, false);
reset role;
select is((select count(*)::int from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000a1' and rol_type = 'oud_papier_ophalen' and bezetter_id is not null), 3,
  'drie namen bij de bestaande dag, in de rol oud papier ophalen');
select is((select count(*)::int from public.leden where voornaam = 'T Nieuw' and type = 'extern'), 1, 'de nieuwe naam is één externe helper, ook al staat hij op twee dagen');
select is((select status || ' ' || coalesce(locatie, '') || ' ' || coalesce(starttijd::text, '') from public.activiteiten where datum = date '2099-07-04' and type = 'oud_papier'),
  'concept T Kesselke 09:00:00', 'een dag zonder activiteit wordt een concept met de gegevens van het voorbeeld');
select is((select count(*)::int from public.oud_papier_aangemaakt where datum = date '2099-07-04'), 1, 'de nieuwe dag staat in de lijst van wat het systeem aanmaakte (nooit dubbel)');
select is((select count(*)::int from public.wijzigingen_log where actie = 'oud_papier_schema'), 2, 'één logregel per activiteit');

-- Nog een keer: iedereen staat er al, er komt niets bij.
set local role authenticated;
select is((public.oud_papier_schema_importeren(current_setting('test.regels')::jsonb) ->> 'toevoegen')::int, 0, 'een tweede keer geeft geen nieuwe indelingen');
select is(public.t_rz($$ select public.oud_papier_schema_importeren('[{"regel": 3, "datum": "2099-06-06", "voornaam": "", "achternaam": "X"}]'::jsonb, false) $$), 'import_fout', 'een regel met een fout houdt alles tegen');
reset role;

select * from finish();
rollback;
