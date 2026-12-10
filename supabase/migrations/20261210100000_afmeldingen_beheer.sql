-- Afmeldingen bijwerken door het bestuur (opdrachtgever, 10-12-2026): achteraf goedzetten wie zich voor een activiteit had afgemeld, ook voor een activiteit die al
-- geweest is. Een lid meldt zich zelf af via meld_af (met deadline, ondergrens en vervanger); dit is de correctie door een beheerder, zonder die regels.
--
--   * alleen een beheerder met een recente code (zoals aanwezigheid; de database weigert de rest, geen_admin);
--   * alleen een gepubliceerde activiteit: een concept is voor leden nog niet zichtbaar;
--   * de lijst is ieder actief lid dat de activiteit mag zien (geen externe helpers, geen beheeraccount);
--   * wie een plek heeft (ook in de bak) kan niet worden afgemeld: haal hem eerst van zijn plek in de indeling (heeft_plek). Zo staat niemand tegelijk
--     ingedeeld en afgemeld;
--   * afmelden haalt de vinkjes van de aanwezigheid van dat lid weg: wie afgemeld is, staat niet meer op die lijst;
--   * in het wijzigingenlog met dezelfde acties als meld_af en trek_afmelding_in, zonder naam en toelichting (Bouwbesluiten 4.6); die staan niet in Wijzigingen.

create function public.afmeldingen_lezen(p_activiteit_id uuid)
returns table (lid_id uuid, voornaam text, achternaam text, afgemeld boolean, plek text)
language plpgsql security definer
set search_path = ''
as $$
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;

  return query
  select l.id,
         l.voornaam,
         l.achternaam,
         exists (select 1 from public.afmeldingen af where af.activiteit_id = p_activiteit_id and af.lid_id = l.id),
         (select string_agg(distinct s.rol_type, ', ') from public.rol_slots s where s.activiteit_id = p_activiteit_id and s.bezetter_id = l.id)
    from public.leden l
   where l.actief and l.type = 'lid' and not l.alleen_beheer
     and intern.lid_mag_zien(p_activiteit_id, l.id)
   order by l.achternaam, l.voornaam, l.id;
end
$$;

create function public.afmelding_zetten(p_activiteit_id uuid, p_lid_id uuid, p_afgemeld boolean) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_status text;
  v_afmelding uuid;
begin
  if not intern.is_beheerder() then
    perform intern.fout('geen_admin');
  end if;
  -- Dezelfde rij-lock als meld_af en activiteit_opslaan: geen indeling en afmelding tegelijk.
  select status into v_status from public.activiteiten where id = p_activiteit_id for update;
  if v_status is null then
    perform intern.fout('geen_bezetter');
  end if;
  if v_status <> 'gepubliceerd' then
    perform intern.fout('activiteit_niet_open');
  end if;
  if not exists (select 1 from public.leden where id = p_lid_id and type = 'lid' and actief and not alleen_beheer) then
    perform intern.fout('lid_onbekend');
  end if;

  if coalesce(p_afgemeld, false) then
    if exists (select 1 from public.rol_slots where activiteit_id = p_activiteit_id and bezetter_id = p_lid_id) then
      perform intern.fout('heeft_plek');
    end if;
    insert into public.afmeldingen (activiteit_id, lid_id) values (p_activiteit_id, p_lid_id)
    on conflict (activiteit_id, lid_id) do nothing
    returning id into v_afmelding;
    if v_afmelding is not null then
      delete from public.aanwezigheid where activiteit_id = p_activiteit_id and lid_id = p_lid_id;
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'afgemeld', 'afmeldingen', v_afmelding,
              format('afmelding gezet door het bestuur voor activiteit %s', p_activiteit_id));
    end if;
  else
    delete from public.afmeldingen where activiteit_id = p_activiteit_id and lid_id = p_lid_id
    returning id into v_afmelding;
    if v_afmelding is not null then
      insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
      values (intern.huidig_lid(), 'afmelding_ingetrokken', 'afmeldingen', v_afmelding,
              format('afmelding weggehaald door het bestuur voor activiteit %s', p_activiteit_id));
    end if;
  end if;
end
$$;

revoke all on function public.afmeldingen_lezen(uuid) from public, anon;
revoke all on function public.afmelding_zetten(uuid, uuid, boolean) from public, anon;
grant execute on function public.afmeldingen_lezen(uuid) to authenticated;
grant execute on function public.afmelding_zetten(uuid, uuid, boolean) to authenticated;
