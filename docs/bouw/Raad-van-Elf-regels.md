# Regels voor de Raad van Elf

Besloten na de bespreking van het bestuur op 7 december 2026. Migratie `20261208120000_raad_van_elf_regels.sql`, databasetest
`raad_van_elf_regels.test.sql`.

## Wat er geldt

Een groep kan `bezettingsregels` hebben (kolom op `groepen`; nu alleen Raad van Elf). Voor leden van zo'n groep gelden drie regels. Voor
andere leden (bijvoorbeeld Dames) gelden ze niet.

| Regel | Wat het systeem doet |
|---|---|
| Drankhaler alleen voor de Raad | Nieuwe indelingen (`activiteit_opslaan`), ruilen (`ruil_dienst`, `beschikbare_vervangers`) en overnemen (`dienst_overnemen`) weigeren een drankhaler buiten de Raad (`drankhaler_geen_raadslid`). Wie er al staat blijft staan. De keuzelijst in het formulier toont voor een drankhaler-plek alleen de Raad en geen externe helpers. |
| Minimaal aanwezig alleen voor de Raad | Het minimum wordt vergeleken met `aantal_aanwezigen_raad` (Raad-leden in de doelgroep die niet zijn afgemeld). Alleen een afmelding van een Raad-lid kan door `onder_ondergrens` worden geblokkeerd; een ander lid kan zich altijd afmelden (dus ook "Dames: geen deadline"). Het beheeroverzicht vergelijkt met `aanwezigen_raad` en zegt "van de Raad van Elf". |
| Maximaal 5 afmeldingen per seizoen | Een Raad-lid kan zich per seizoen 5 keer afmelden voor een seizoensactiviteit; de zesde geeft `afmeldlimiet` en het scherm zegt dat het lid contact opneemt met de Vorst. Oud papier telt niet mee. Intrekken van een afmelding verlaagt de teller. Een aanvraag- of goedkeuringsstap is er niet. |

## Aannames

- "Raad van 11" is de groep met bezettingsregels; per vereniging in te stellen met `update public.groepen set bezettingsregels = true where naam = '…'`.
- De limiet telt alleen gepubliceerde seizoensactiviteiten van hetzelfde seizoen (1 september is de grens).
- De afmelding van een zieke bij het overnemen door een lid (nog te bouwen) telt niet mee voor de 5.
