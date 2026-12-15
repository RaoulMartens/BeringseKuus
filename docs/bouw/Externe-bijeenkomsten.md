# Externe bijeenkomsten van het bestuur

Besloten na de bespreking van het bestuur op 7 december 2026 (de rol van de beheerder staat in `Raad-van-Elf-regels.md`).
Migratie `20261209100000_externe_bijeenkomsten.sql`, databasetest `extern_vlag.test.sql`.

## Wat er geldt

Bestuursleden wonen per seizoen minimaal 3 externe bijeenkomsten bij. Externe bijeenkomsten zijn de externe recepties (5), het
P&M Liedjesfestival en de Machtsoverdracht.

- Een activiteit heeft een vlag `extern` (kolom op `activiteiten`, standaard uit). De beheerder zet hem met het vinkje "Externe
  bijeenkomst" onder "Voor wie" in het formulier; `activiteit_opslaan` verwerkt hem met de rest van het formulier (veld `extern`).
- Het beheeroverzicht toont de kaart "Bestuur: externe bijeenkomsten" zodra er een gepubliceerde externe bijeenkomst in het seizoen is. Onder de
  kop staat één keer wat voor iedereen geldt ("Minimaal 3 per seizoen. 3 geweest, nog 4 gepland."); per bestuurslid alleen de naam
  en de stand ("1 van 3", ook "3 van 3": geen kleur en geen "Klaar"), het lid met de minste vooraan, en een tweede regel "n keer
  afgemeld" alleen bij wie zich voor een externe bijeenkomst afmeldde (ontwerp 15-12-2026, eerst stond alles per regel en liep de
  tekst over twee regels). De teller blokkeert niets.
- Bijgewoond = de bijeenkomst is voorbij (datum voor vandaag), gepubliceerd, en het lid heeft zich niet afgemeld.
- Het bestuur = de leden van de groep "Bestuur" die meetellen (actief, geen beheeraccount).

## Aannames (nog te bevestigen door de opdrachtgever)

- Afmelden voor een externe bijeenkomst blijft vrij en telt gewoon als niet bijgewoond.
- De 7 bijeenkomsten staan in het programma; de beheerder zet het vinkje aan.

## Nog niet

- De vlag zit niet in het Excel-sjabloon, de import en "vorig seizoen kopiëren": daar zet je hem na het aanmaken per activiteit.
- Leden zien geen label "extern" op de activiteit.
