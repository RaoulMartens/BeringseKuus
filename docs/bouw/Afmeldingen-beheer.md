# Afmeldingen bijwerken door het bestuur (10-12-2026)

De opdrachtgever wilde de afmeldingen van de activiteiten in november achteraf goed in het platform zetten. Een lid kon zich alleen zelf afmelden (met deadline,
minimaal aanwezig en een vervanger); het bestuur kon niets.

## Hoe het werkt

- **Waar:** Beheer, bij een gepubliceerde activiteit, kaart "Afmeldingen" met het aantal en "Afmeldingen bijwerken"
  (`/beheer/activiteiten/[id]/afmeldingen`). Ook bij een activiteit die al geweest is.
- **De lijst:** ieder actief lid dat de activiteit mag zien (geen externe helpers, geen beheeraccount), met een vakje per lid, zoeken en het filter "Alleen afgemeld".
  Een tik gaat meteen naar de database, zoals bij de aanwezigheid; mislukt hij, dan springt het vinkje terug en staat de reden erboven.
- **Wie een plek heeft** (ook in de bak) kan niet worden afgemeld: het vakje staat uit, met de plek eronder. Haal hem eerst van zijn plek in de indeling.
  Zo staat niemand tegelijk ingedeeld en afgemeld.
- **Geen deadline, geen minimum, geen vervanger:** dit is een correctie door het bestuur, niet het afmelden zelf. Een toelichting wordt niet gevraagd.
- **Aanwezigheid:** afmelden haalt de vinkjes van de aanwezigheid van dat lid weg; wie afgemeld is, staat niet meer op die lijst.
- **Wijzigingenlog:** dezelfde acties als wanneer een lid het zelf doet (`afgemeld`, `afmelding_ingetrokken`), zonder naam en toelichting; ze staan niet in het
  overzicht Wijzigingen (Bouwbesluiten 4.6).
- **Database** (migratie `20261210100000_afmeldingen_beheer.sql`): `afmeldingen_lezen` en `afmelding_zetten`, alleen voor een beheerder met een recente code,
  alleen bij een gepubliceerde activiteit, met dezelfde rij-lock als `meld_af`.
- **Geen bericht:** het lid krijgt hier geen mail van.

## Tests

`supabase/tests/database/afmeldingen_beheer.test.sql`, `src/lib/afmeldingenbeheer.test.ts` en `e2e/bestuur.spec.ts`.
