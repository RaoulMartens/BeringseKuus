-- Eenmalig, op verzoek van de opdrachtgever (08-12-2026): voor alle activiteiten tot en met de ledenvergadering van 8 maart 2027 is de
-- afmelddeadline 24 december 2026 om 20:00 (Nederlandse tijd), zodat het niet per activiteit met de hand hoeft. Een bestaande deadline wordt
-- overschreven. Een rechtstreekse update: er gaat geen bericht naar de leden (berichten komen uit activiteit_opslaan). Een geannuleerde
-- activiteit blijft zoals hij is. Bij een lege database (lokaal, tests) raakt dit niets.

update public.activiteiten
   set afmeld_deadline = timestamptz '2026-12-24 20:00:00 Europe/Amsterdam'
 where datum <= date '2027-03-08'
   and status <> 'geannuleerd';
