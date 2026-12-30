-- Eenmalig, op verzoek van de opdrachtgever (30-12-2026): voor alle activiteiten vanaf vandaag tot en met de ledenvergadering van
-- 8 maart 2027 wordt de afmeld-deadline 30 december 2026 om 21:30 (Nederlandse tijd). Een bestaande deadline wordt overschreven, een
-- lege ingevuld. De eigen deadline van de aanhang blijft zoals hij is, en een geannuleerde activiteit ook.
--
-- Zonder bericht aan de leden, ook op verzoek. Ook een rechtstreekse update legt een beginsituatie vast (berichten_voor) waar de
-- uitgestelde trigger aan het einde van de transactie berichten van maakt (20261117120000). Die beginsituatie gaat daarom in dezelfde
-- transactie weer weg. Alles staat in één do-blok, dus in één transactie, ook als de migratie per opdracht wordt uitgevoerd.
--
-- De versie gaat omhoog: wie het formulier nog open heeft, krijgt bij Opslaan te horen dat de activiteit is gewijzigd, in plaats van de
-- oude deadline terug te zetten (en daar wel een bericht over te sturen).

do $$
begin
  update public.activiteiten
     set afmeld_deadline = timestamptz '2026-12-30 21:30:00 Europe/Amsterdam',
         versie = versie + 1
   where datum between date '2026-12-30' and date '2027-03-08'
     and status <> 'geannuleerd'
     and afmeld_deadline is distinct from timestamptz '2026-12-30 21:30:00 Europe/Amsterdam';

  delete from public.berichten_voor where txid = txid_current();
end
$$;
