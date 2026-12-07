# Aanwezigheid bijhouden (bestuur, 7-12-2026)

Het bestuur telt bij de bus: iedereen loopt in en uit. Per activiteit vinkt het bestuur af wie er is, in de app, zonder te hoeven tellen.

## Hoe het werkt

- **Waar:** Beheer, bij de activiteit, "Aanwezigheid bijhouden" (`/beheer/activiteiten/[id]/aanwezigheid`). Een bestuurslid ziet dezelfde knop ook op het ledenscherm van de activiteit.
- **Momenten:** met een bus (er is een vertrektijd) twee lijsten: *Heen* (de bus naar de activiteit toe) en *Terug*; zonder bus één: *Aanwezig*.
- **Wie staat erop:** de leden die de activiteit mogen zien en zich niet hebben afgemeld, plus iedereen met een plek, ook een externe helper (met de rol erbij).
- **Aanvinken:** een tik per persoon, een groot vakje (60 px hoog, gemaakt voor een telefoon). De teller bovenaan ("23 van 27") loopt mee; "Nog niet aangevinkt" laat zien wie er nog mist. Een tik gaat meteen naar de database; mislukt hij, dan springt het vinkje terug en staat de reden erboven.
- **Database** (migratie `20261207110000_aanwezigheid.sql`): tabel `aanwezigheid` (activiteit, lid, moment, wie het aanvinkte en wanneer), de functies `aanwezigheid_lezen` en `aanwezig_zetten`, alleen voor een beheerder met een recente code.
- **Niet in het wijzigingenlog:** aanvinken is geen wijziging van de planning; een tik per persoon zou het log volstoppen. Wie het deed en wanneer staat in de rij zelf.
- **Wat het niet doet:** wat er wordt bewaard telt nergens mee (nog niet in "Wie is aan de beurt?"). Later te gebruiken om te zien wie er echt was.

## Tests

`supabase/tests/database/aanwezigheid.test.sql`, `src/lib/aanwezigheid.test.ts` en `e2e/bestuur.spec.ts`.
