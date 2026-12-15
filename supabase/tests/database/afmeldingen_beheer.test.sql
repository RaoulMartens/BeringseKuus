-- Databasetests voor afmeldingen bijwerken door het bestuur (migratie 20261210100000): wie het mag, achteraf afmelden, wat niet kan. Draaien met: npm run test:db.
-- Alleen eigen namen ("T ...").


begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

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
select pg_temp.maak('t_dienst');
select set_config('test.lid', (select lid::text from pg_temp.gebruikers where naam = 't_lid'), true);
select set_config('test.dienst', (select lid::text from pg_temp.gebruikers where naam = 't_dienst'), true);

-- Een activiteit die al geweest is (november), en een concept.
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status) values
  ('00000000-0000-4000-8000-0000000000e1', 'T Geweest', date '2026-11-14', '19:00', '23:00', 'T Zaal', 'gepubliceerd'),
  ('00000000-0000-4000-8000-0000000000e2', 'T Concept', date '2099-06-01', '19:00', '23:00', 'T Zaal', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde)
values ('00000000-0000-4000-8000-0000000000e1', 'tapper', current_setting('test.dienst')::uuid, 1);
insert into public.aanwezigheid (activiteit_id, lid_id, moment)
values ('00000000-0000-4000-8000-0000000000e1', current_setting('test.lid')::uuid, 'aanwezig');

-- ===== 1. Wie het mag =====
select pg_temp.als('t_lid', 'aal2');
set local role authenticated;
select is(public.t_rz($$ select * from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') $$), 'geen_admin', 'een gewoon lid leest de lijst niet');
select is(public.t_rz($$ select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', current_setting('test.lid')::uuid, true) $$), 'geen_admin',
  'en meldt niemand af');
reset role;
select pg_temp.als('t_beheer', 'aal1');
set local role authenticated;
select is(public.t_rz($$ select * from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') $$), 'geen_admin', 'een beheerder zonder recente code ook niet');
reset role;

-- ===== 2. De lijst en afmelden achteraf =====
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select is((select afgemeld from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') where lid_id = current_setting('test.lid')::uuid), false,
  'in het begin is het lid niet afgemeld');
select is((select plek from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') where lid_id = current_setting('test.dienst')::uuid), 'tapper',
  'wie een plek heeft, staat erop met de plek');
select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', current_setting('test.lid')::uuid, true);
select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', current_setting('test.lid')::uuid, true);
select is((select afgemeld from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') where lid_id = current_setting('test.lid')::uuid), true,
  'een activiteit die al geweest is: afmelden kan, twee keer is geen fout');
reset role;
select is((select count(*)::int from public.aanwezigheid where lid_id = current_setting('test.lid')::uuid), 0, 'het vinkje bij de aanwezigheid is weg');
select is((select count(*)::int from public.wijzigingen_log where actie = 'afgemeld' and omschrijving like '%00000000-0000-4000-8000-0000000000e1 lid %'), 1,
  'één regel in het log, zonder naam of reden (alleen id''s)');
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', current_setting('test.lid')::uuid, false);
select is((select afgemeld from public.afmeldingen_lezen('00000000-0000-4000-8000-0000000000e1') where lid_id = current_setting('test.lid')::uuid), false,
  'de afmelding weghalen kan ook');
select is((select omschrijving from public.wijzigingen_lezen('afmeldingen') order by id desc limit 1),
  (select format('Afmelding van %s %s voor %s (%s) weggehaald', l.voornaam, l.achternaam, a.naam, to_char(a.datum, 'DD-MM-YYYY'))
     from public.leden l, public.activiteiten a where l.id = current_setting('test.lid')::uuid and a.id = '00000000-0000-4000-8000-0000000000e1'),
  'het log noemt het lid, ook als de afmelding weg is');
select is((select omschrijving from public.wijzigingen_lezen('afmeldingen') order by id desc offset 1 limit 1),
  (select format('%s %s afgemeld voor %s (%s)', l.voornaam, l.achternaam, a.naam, to_char(a.datum, 'DD-MM-YYYY'))
     from public.leden l, public.activiteiten a where l.id = current_setting('test.lid')::uuid and a.id = '00000000-0000-4000-8000-0000000000e1'),
  'en wie het bestuur afmeldde');

-- ===== 3. Wat niet kan =====
select is(public.t_rz($$ select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', current_setting('test.dienst')::uuid, true) $$), 'heeft_plek',
  'wie een plek heeft, wordt niet afgemeld');
select is(public.t_rz($$ select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e2', current_setting('test.lid')::uuid, true) $$), 'activiteit_niet_open',
  'een concept niet');
select is(public.t_rz($$ select public.afmelding_zetten(gen_random_uuid(), current_setting('test.lid')::uuid, true) $$), 'geen_bezetter', 'een onbekende activiteit');
select is(public.t_rz($$ select public.afmelding_zetten('00000000-0000-4000-8000-0000000000e1', gen_random_uuid(), true) $$), 'lid_onbekend', 'een onbekend lid');
reset role;

select * from finish();
rollback;
