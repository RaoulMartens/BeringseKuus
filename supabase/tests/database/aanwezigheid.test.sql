-- Databasetests voor aanwezigheid bijhouden (migratie 20261207110000): wie het mag, de lijst, aanvinken en uitvinken. Draaien met: npm run test:db.
-- Alleen eigen namen ("T ...").


begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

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
select pg_temp.maak('t_afgemeld');
select set_config('test.lid', (select lid::text from pg_temp.gebruikers where naam = 't_lid'), true);
select set_config('test.afgemeld', (select lid::text from pg_temp.gebruikers where naam = 't_afgemeld'), true);
select set_config('test.beheerder', (select lid::text from pg_temp.gebruikers where naam = 't_beheer'), true);

insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, status)
values ('00000000-0000-4000-8000-0000000000f1', 'T Aanwezig', date '2099-06-01', '19:00', '23:00', 'T Zaal', 'gepubliceerd');
insert into public.leden (id, voornaam, achternaam, type) values ('00000000-0000-4000-8000-0000000000f2', 'T Extern', 'Helper', 'extern');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde) values
  ('00000000-0000-4000-8000-0000000000f1', 'tapper', current_setting('test.lid')::uuid, 1),
  ('00000000-0000-4000-8000-0000000000f1', 'ober', '00000000-0000-4000-8000-0000000000f2', 2);
insert into public.afmeldingen (activiteit_id, lid_id) values ('00000000-0000-4000-8000-0000000000f1', current_setting('test.afgemeld')::uuid);

-- ===== 1. Wie het mag =====
select pg_temp.als('t_lid', 'aal2');
set local role authenticated;
select is(public.t_rz($$ select * from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') $$), 'geen_admin', 'een gewoon lid leest de lijst niet');
select is(public.t_rz($$ select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'heen', true) $$), 'geen_admin', 'en vinkt niemand aan');
reset role;
select pg_temp.als('t_beheer', 'aal1');
set local role authenticated;
select is(public.t_rz($$ select * from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') $$), 'geen_admin', 'een beheerder zonder recente code ook niet');
reset role;

-- ===== 2. De lijst =====
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select ok((select bool_and(not heen and not terug and not aanwezig) from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1')), 'in het begin is niemand aangevinkt');
select ok(exists (select 1 from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') where lid_id = current_setting('test.lid')::uuid and rol = 'tapper'),
  'een lid met een dienst staat erop, met de rol');
select ok(exists (select 1 from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') where lid_id = '00000000-0000-4000-8000-0000000000f2' and extern),
  'een externe helper met een plek staat erop');
select ok(not exists (select 1 from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') where lid_id = current_setting('test.afgemeld')::uuid),
  'wie zich heeft afgemeld staat er niet op');
-- ===== 3. Aanvinken =====
select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'heen', true);
select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'heen', true);
select is((select heen::text || terug::text from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') where lid_id = current_setting('test.lid')::uuid), 'truefalse',
  'aangevinkt voor heen, dubbel aanvinken is geen fout en geen tweede rij');
select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'terug', true);
select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'heen', false);
select is((select heen::text || terug::text from public.aanwezigheid_lezen('00000000-0000-4000-8000-0000000000f1') where lid_id = current_setting('test.lid')::uuid), 'falsetrue',
  'uitvinken haalt alleen dat moment weg');
select is(public.t_rz($$ select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', current_setting('test.lid')::uuid, 'onzin', true) $$), 'veld_ongeldig', 'een onbekend moment');
select is(public.t_rz($$ select public.aanwezig_zetten(gen_random_uuid(), current_setting('test.lid')::uuid, 'heen', true) $$), 'geen_bezetter', 'een onbekende activiteit');
select is(public.t_rz($$ select public.aanwezig_zetten('00000000-0000-4000-8000-0000000000f1', gen_random_uuid(), 'heen', true) $$), 'lid_onbekend', 'een onbekend lid');
reset role;
select is((select door_lid_id from public.aanwezigheid where lid_id = current_setting('test.lid')::uuid and moment = 'terug'), current_setting('test.beheerder')::uuid, 'wie het aanvinkte, staat erbij');
select is((select count(*)::int from public.wijzigingen_log where tabel = 'aanwezigheid'), 0, 'aanvinken staat niet in het wijzigingenlog');

select * from finish();
rollback;
