-- Databasetests voor het aanvullen van lege oud-papierplekken (migratie 20261207130000): rechten, de proef, wie er wordt gekozen en wat blijft staan. Draaien met: npm run test:db.
-- Alleen eigen namen ("t_...").


begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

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
select pg_temp.maak('t_a');
select pg_temp.maak('t_b');
select pg_temp.maak('t_c');
select pg_temp.maak('t_d');

-- Alleen onze eigen leden doen mee.
update public.leden set actief = false where voornaam not like 't\_%';

-- Drie oud-papierdagen als concept: een vrijdag en zaterdag naast elkaar en een dag twee weken later, elk met één lege plek.
delete from public.activiteiten where type = 'oud_papier';
delete from public.oud_papier_aangemaakt;
insert into public.activiteiten (id, naam, datum, starttijd, eindtijd, locatie, type, status) values
  ('00000000-0000-4000-8000-0000000000b1', 'Oud papier', date '2099-06-05', '09:00', '12:00', 'T Kesselke', 'oud_papier', 'concept'),
  ('00000000-0000-4000-8000-0000000000b2', 'Oud papier', date '2099-06-06', '09:00', '12:00', 'T Kesselke', 'oud_papier', 'concept'),
  ('00000000-0000-4000-8000-0000000000b3', 'Oud papier', date '2099-06-19', '09:00', '12:00', 'T Kesselke', 'oud_papier', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, volgorde)
select id, 'oud_papier_ophalen', 1 from public.activiteiten where type = 'oud_papier';

-- Een kaal concept (geen tijden, geen locatie, alleen de eindverantwoordelijke) op een vrijdag; de volledige vrijdag van 5 juni is het voorbeeld.
insert into public.activiteiten (id, naam, datum, type, status)
values ('00000000-0000-4000-8000-0000000000b4', 'Oud papier', date '2099-06-12', 'oud_papier', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, volgorde) values ('00000000-0000-4000-8000-0000000000b4', 'eindverantwoordelijke', 0);

-- t_c heeft dit seizoen al drie diensten: die komt als laatste aan de beurt.
insert into public.activiteiten (id, naam, datum, status) values
  ('00000000-0000-4000-8000-0000000000c1', 'T Bal een', date '2099-03-01', 'concept'),
  ('00000000-0000-4000-8000-0000000000c2', 'T Bal twee', date '2099-03-02', 'concept'),
  ('00000000-0000-4000-8000-0000000000c3', 'T Bal drie', date '2099-03-03', 'concept');
insert into public.rol_slots (activiteit_id, rol_type, bezetter_id, volgorde)
select id, 'tapper', (select lid from pg_temp.gebruikers where naam = 't_c'), 1 from public.activiteiten where naam like 'T Bal%';

-- ===== 1. Wie het mag =====
select pg_temp.als('t_a', 'aal2');
set local role authenticated;
select is(public.t_rz($$ select public.oud_papier_aanvullen() $$), 'geen_admin', 'een gewoon lid vult niets aan');
reset role;

-- ===== 2. De proef =====
select pg_temp.als('t_beheer', 'aal2');
set local role authenticated;
select set_config('test.proef', public.oud_papier_aanvullen()::text, true);
reset role;
select is((current_setting('test.proef')::jsonb ->> 'aantal')::int, 4, 'de proef stelt vier plekken voor, ook voor het kale concept dat plekken krijgt van het voorbeeld');
select is((current_setting('test.proef')::jsonb ->> 'gegevens')::int, 1, 'en meldt dat één kaal concept de gegevens van het voorbeeld krijgt');
select is((select locatie from public.activiteiten where id = '00000000-0000-4000-8000-0000000000b4'), null, 'maar een proef schrijft niets, ook de gegevens niet');
select is((select count(*)::int from public.rol_slots s join public.activiteiten a on a.id = s.activiteit_id
            where a.type = 'oud_papier' and s.bezetter_id is not null), 0, 'en schrijft niets');

-- ===== 3. Aanvullen =====
set local role authenticated;
select public.oud_papier_aanvullen(false);
reset role;
select is((select count(*)::int from public.rol_slots s join public.activiteiten a on a.id = s.activiteit_id
            where a.type = 'oud_papier' and s.rol_type = 'oud_papier_ophalen' and s.bezetter_id is not null), 4, 'alle vier de plekken zijn gevuld');
select isnt((select bezetter_id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000b1' and rol_type = 'oud_papier_ophalen'),
            (select bezetter_id from public.rol_slots where activiteit_id = '00000000-0000-4000-8000-0000000000b2' and rol_type = 'oud_papier_ophalen'),
  'de vrijdag en de zaterdag erna gaan naar verschillende mensen');
select is((select count(*)::int from public.rol_slots where bezetter_id = (select lid from pg_temp.gebruikers where naam = 't_c')
            and rol_type = 'oud_papier_ophalen'), 0, 'wie dit seizoen al drie diensten heeft, komt niet aan de beurt zolang anderen minder hebben');
select is((select count(*)::int from public.wijzigingen_log where actie = 'oud_papier_aanvullen'), 5, 'een logregel per activiteit en één voor het overnemen van de gegevens');

select is((select locatie || ' ' || starttijd::text from public.activiteiten where id = '00000000-0000-4000-8000-0000000000b4'), 'T Kesselke 09:00:00', 'het kale concept heeft nu locatie en tijden van het voorbeeld');

-- Nog een keer: er is niets meer leeg.
set local role authenticated;
select is((public.oud_papier_aanvullen() ->> 'aantal')::int, 0, 'een tweede keer vult niets meer aan');
reset role;

select * from finish();
rollback;
