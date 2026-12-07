-- Aanwezigheid bijhouden (bestuur, 7-12-2026): per activiteit vinkt het bestuur af wie er is, bij het vertrek van de bus naar de activiteit toe en bij het vertrek terug (of, bij een activiteit
-- zonder bus, één keer: aanwezig). Zo hoeft niemand bij het instappen te tellen terwijl iedereen de bus in en uit loopt, en kan het bestuur controleren of iedereen er is.
--
--   * een rij in `aanwezigheid` betekent "aangevinkt"; uitvinken haalt de rij weg. Per activiteit, lid en moment één rij;
--   * alleen een beheerder met een recente code leest of zet iets (R41-stijl: de database weigert de rest, geen_admin);
--   * de lijst is wie er volgens het systeem komt (leden die de activiteit mogen zien en zich niet hebben afgemeld) plus wie een plek heeft, ook een externe helper;
--   * aanvinken is geen wijziging van de planning en komt dus niet in het wijzigingenlog (een tik per persoon per moment zou het log volstoppen); wie het aanvinkte en wanneer,
--     staat wel in de rij zelf;
--   * wat er wordt bewaard telt nergens mee. Wie er echt was, is later te gebruiken voor het overzicht van wie er was.

create table public.aanwezigheid (
  activiteit_id uuid not null references public.activiteiten (id) on delete cascade,
  lid_id uuid not null references public.leden (id) on delete restrict,
  moment text not null check (moment in ('heen', 'terug', 'aanwezig')),
  door_lid_id uuid references public.leden (id) on delete set null,
  aangevinkt_op timestamptz not null default now(),
  primary key (activiteit_id, lid_id, moment)
);
alter table public.aanwezigheid enable row level security;
create index aanwezigheid_lid on public.aanwezigheid (lid_id);
create index aanwezigheid_door_lid on public.aanwezigheid (door_lid_id);
revoke truncate on public.aanwezigheid from service_role;

-- De lijst: wie er komt en per moment of die is aangevinkt.
create function public.aanwezigheid_lezen(p_activiteit_id uuid)
returns table (lid_id uuid, voornaam text, achternaam text, extern boolean, rol text, heen boolean, terug boolean, aanwezig boolean)
language plpgsql security definer
set search_path = ''
as $$
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

  return query
  with deelnemers as (
    select l.id
      from public.activiteiten a
      join public.leden l on l.actief and l.type = 'lid' and not l.alleen_beheer
     where a.id = p_activiteit_id
       and intern.lid_mag_zien(a.id, l.id)
       and not exists (select 1 from public.afmeldingen af where af.activiteit_id = a.id and af.lid_id = l.id)
    union
    select s.bezetter_id
      from public.rol_slots s
      join public.leden l on l.id = s.bezetter_id and l.actief
     where s.activiteit_id = p_activiteit_id and s.rol_type <> 'bak'
  )
  select l.id,
         l.voornaam,
         l.achternaam,
         l.type = 'extern',
         (select string_agg(distinct s.rol_type, ', ') from public.rol_slots s where s.activiteit_id = p_activiteit_id and s.bezetter_id = l.id and s.rol_type <> 'bak'),
         exists (select 1 from public.aanwezigheid w where w.activiteit_id = p_activiteit_id and w.lid_id = l.id and w.moment = 'heen'),
         exists (select 1 from public.aanwezigheid w where w.activiteit_id = p_activiteit_id and w.lid_id = l.id and w.moment = 'terug'),
         exists (select 1 from public.aanwezigheid w where w.activiteit_id = p_activiteit_id and w.lid_id = l.id and w.moment = 'aanwezig')
    from deelnemers d
    join public.leden l on l.id = d.id
   order by l.achternaam, l.voornaam, l.id;
end
$$;

-- Aanvinken of uitvinken. Dubbel aanvinken (twee beheerders tegelijk) is geen fout.
create function public.aanwezig_zetten(p_activiteit_id uuid, p_lid_id uuid, p_moment text, p_aanwezig boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  if p_moment is null or p_moment not in ('heen', 'terug', 'aanwezig') then
    perform intern.fout('veld_ongeldig', jsonb_build_object('veld', 'moment'));
  end if;
  if not exists (select 1 from public.activiteiten where id = p_activiteit_id) then
    perform intern.fout('geen_bezetter');
  end if;
  if not exists (select 1 from public.leden where id = p_lid_id and type in ('lid', 'extern')) then
    perform intern.fout('lid_onbekend');
  end if;

  if coalesce(p_aanwezig, false) then
    insert into public.aanwezigheid (activiteit_id, lid_id, moment, door_lid_id)
    values (p_activiteit_id, p_lid_id, p_moment, intern.huidig_lid())
    on conflict (activiteit_id, lid_id, moment) do nothing;
  else
    delete from public.aanwezigheid where activiteit_id = p_activiteit_id and lid_id = p_lid_id and moment = p_moment;
  end if;
end
$$;

revoke all on function public.aanwezigheid_lezen(uuid) from public, anon;
revoke all on function public.aanwezig_zetten(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.aanwezigheid_lezen(uuid) to authenticated;
grant execute on function public.aanwezig_zetten(uuid, uuid, text, boolean) to authenticated;
