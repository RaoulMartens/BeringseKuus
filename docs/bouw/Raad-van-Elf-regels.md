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

### Alleen als de Raad tot de doelgroep hoort (23-12-2026)

Bij een activiteit voor alleen het bestuur (verkoop van donateurskaarten) vroeg het systeem toch een minimum van de Raad. Migratie
`20261223100000`, databasetest `minimum_en_groep.test.sql`:

- Het minimum geldt alleen bij "Iedereen" of als een groep met bezettingsregels in *Voor wie* staat. Anders geeft
  `intern.aantal_aanwezigen_raad` leeg (null): `meld_af` en `dienst_overnemen` blokkeren dan niet, ook niet een raadslid dat in het
  bestuur zit, en het beheeroverzicht toont geen minimum.
- In het formulier mag *Minimaal aanwezig* 0 zijn: 0 of leeg is geen minimum (opgeslagen als leeg).

## Eigen afmeld-deadline voor de aanhang (23-12-2026)

Gevraagd door de opdrachtgever op 8 en 23 december ("andere afmelddeadline dames"). Migratie `20261223120000`, databasetest
`deadline_aanhang.test.sql`:

- De groep Dames heet "Aanhang van RV11 en bestuur" en heeft het kenmerk `groepen.aanhang`.
- Een activiteit heeft naast de deadline van de Raad een eigen `afmeld_deadline_aanhang` (formulier: "Afmeld-deadline aanhang").
  Daarna kan een lid van de aanhang zich niet meer zelf afmelden: `meld_af` geeft `deadline_aanhang` en het scherm verwijst naar de
  eindverantwoordelijke. Leeg = geen deadline, zoals voorheen.
- Een lid dat ook in de Raad zit, volgt de regels van de Raad.
- Eigen schema: wie alleen in de aanhang zit, doet bij "Iedereen" niet mee (`intern.alleen_aanhang` in `lid_mag_zien` en
  `aantal_aanwezigen`). De aanhang ziet een activiteit en telt mee alleen als hun groep bij *Voor wie* staat.
- Niet meegenomen: een reeks (meer dagen tegelijk), kopiëren en de Excel-import zetten deze deadline niet; de beheerder vult hem per
  activiteit in. Bij de ledenimport heet de groep voortaan "Aanhang van RV11 en bestuur".

## Aannames

- "Raad van 11" is de groep met bezettingsregels; per vereniging in te stellen met `update public.groepen set bezettingsregels = true where naam = '…'`.
- De limiet telt alleen gepubliceerde seizoensactiviteiten van hetzelfde seizoen (1 september is de grens).
- De afmelding van een zieke bij het overnemen door een lid (nog te bouwen) telt niet mee voor de 5.

## Eindverantwoordelijke ook BOB of bonnenkassa (08-12-2026)

Op verzoek van het bestuur mag de eindverantwoordelijke van een activiteit er ook de BOB of de bonnenkassa bij doen. De regel "een lid, een plek per
activiteit" (R6, R20) blijft, met deze ene uitzondering. Migratie `20261208140000`:

- De uitgestelde constraint `geen_dubbelboeking` is een exclusion constraint geworden die de eindverantwoordelijke-plek negeert (vangnet).
- `intern.dubbele_bezetters` (voor `activiteit_opslaan`) en `intern.mag_erbij` (voor `ruil_dienst`, `dienst_overnemen`, `beschikbare_vervangers`)
  houden de nette toets: eindverantwoordelijke met tapper, buffet, ober, drankhaler of fotograaf blijft `dubbelboeking`.
- In het formulier sluiten de plekken eindverantwoordelijke en BOB/bonnenkassa elkaar niet meer uit in de keuzelijsten.
- Zo iemand kan de bonnenkassa overdragen, maar zich niet afmelden: hij houdt een beheerrol (`heeft_adminrol`).
- Een plek in de bak blijft apart: wie in de bak staat heeft geen andere plek.
