-- Eenmalig (bestuur, 7-12-2026): de oud-papierconcepten die kaal zijn aangemaakt (de nachtelijke taak had toen geen voorbeeld) krijgen de starttijd en locatie uit de kop van het rooster van het bestuur:
-- "Ophalen Oud papier Aanvang 9.00 uur bij Kesselke (Van der Linden)". Alleen wat nog leeg is, en alleen concepten van vandaag of later; wat er al staat, blijft. De eindtijd staat niet in het rooster.
-- Daarna hebben de volgende kale concepten die de nachtelijke taak maakt een voorbeeld (starttijd en locatie bekend).

do $$
declare
  v_vandaag date := intern.vandaag(now());
  r record;
begin
  for r in
    select a.id, a.datum
      from public.activiteiten a
     where a.type = 'oud_papier' and a.status = 'concept' and a.datum >= v_vandaag
       and (a.starttijd is null or a.locatie is null)
     order by a.datum
  loop
    update public.activiteiten
       set starttijd = coalesce(starttijd, time '09:00'), locatie = coalesce(locatie, 'Kesselke (Van der Linden)')
     where id = r.id;
    insert into public.wijzigingen_log (door_lid_id, actie, tabel, rij_id, omschrijving)
    values (null, 'oud_papier_aanvullen', 'activiteiten', r.id,
            format('Starttijd en locatie ingevuld uit het oud papier-schema bij Oud papier (%s)', to_char(r.datum, 'DD-MM-YYYY')));
  end loop;
end
$$;
