# Wie is aan de beurt? (UC-012, FO 9.2, bouwgids 8.2)

De opdrachtgever vroeg om een fijn overzicht voor de beheerders: wie is er dit seizoen nog niet aan de beurt geweest, zodat het
bestuur die kan invullen. Het systeem telt en laat zien; het bestuur beslist (FO 9.2). Geen "eerlijke verdeling" die iets
automatisch indeelt, en geen weging naar zwaarte: alleen aantallen.

## Wat een beheerder ziet

Er is geen eigen lijst met tellers. Het staat op de plek waar de keuze wordt gemaakt:

- **Snelkeuze onder de eerste lege plek van een rol.** Eén compacte regel in het vlak van het veld: een bliksem, de voornamen van
  wie nog geen dienst heeft als pillen met een plus (maximaal vijf), en "Alle ›" rechts. Een tik zet die persoon op de plek. De
  keuzelijst werkt gewoon door; het is een hulp, geen regel. Dezelfde voornaam twee keer in de rij: dan "Jan P.", en is ook die
  letter gelijk de hele naam (`kortNaam` in `src/lib/naam.ts`). Geen snelkeuze bij een rol zonder lege plek en nooit bij de
  eindverantwoordelijke (een vaste, benoemde persoon).
- **Keuzelijst:** wie dit seizoen nog geen dienst heeft staat bovenaan in een eigen groep, **Nog niet aan de beurt**; de rest staat
  daaronder op alfabet, met "— 1 dienst dit seizoen" bij wie er één heeft.
- **Diensten en afmeldingen `/beheer/verdeling`** (sinds 10-12-2026; vervangt het raster met bolletjes en de lijst "Afmeldingen
  per lid"): één rustige tabel met per lid het aantal diensten, hoe vaak het lid zich afmeldde (gepubliceerde
  activiteiten van het seizoen) en de laatste en volgende dienst. Sorteren op elke kolomkop, zoeken op naam, filteren op groep;
  een rij opent het lid. De groepen en hoe vaak iemand drankhaler of fotograaf was staan klein onder de naam, zodat de tabel in de hoofdkolom past. Rechts de totalen van het seizoen.
  Op mobiel vallen de datums weg. Ingang: een eigen kaart "Indelen" op het beheeroverzicht, met hoeveel leden nog geen
  dienst hebben. `/beheer/afmeldingen` stuurt door naar deze tabel. Ontwerp: `admin-verdeling` in het visuele prototype.

## Wat er telt

Elke bezette plek van een lid bij een concept of gepubliceerde activiteit van het seizoen, oud papier erbij. Niet: de bak (geen
dienst, R23), een geannuleerde activiteit (BG 5.4), een externe helper (staat er niet in, BG 9), een beheeraccount. Het seizoen
is het huidige (`public.huidig_seizoen`, begin 1 september). `?seizoen=2025` toont een ander seizoen, maar staat niet in het
scherm.

**Drankhaler en fotograaf tellen mee (30-12-2026).** Van 8 tot 30 december telden ze apart: niet iedereen kan ze doen. Daardoor sprak
het scherm zichzelf tegen: ze zaten wel in het totaal en in "Volgende dienst", niet in de kolom, en wie alleen drankhaler was stond bij
"nog zonder dienst". Nu telt overal hetzelfde, ook in de keuzelijst; de uitsplitsing staat klein onder de naam. Bij een plek voor een
drankhaler of fotograaf toont de keuzelijst nog steeds hoe vaak iemand die rol had.

**Wat er achter de getallen zit.** De ledenpagina (`/beheer/leden/[lidId]`) toont bovenaan de diensten (komend, dan geweest) en de
afmeldingen van dit seizoen, elk met een link naar de activiteit (`leesSeizoenVanLid`, `maakSeizoensoverzicht`; dezelfde filters als de
tabel). Komende plekken die niet als dienst tellen staan daar apart onder "Ook ingedeeld, telt hier niet mee".

## Hoe het is gebouwd

- `src/lib/verdeling.ts`: zuivere logica (`telDiensten`, `maakVerdeling`, `maakIndeeltabel`, `sorteerIndeeltabel`), met tests.
- `src/app/beheer/verdeling/gegevens.ts`: leest leden en plekken via de rechten van de database; `leesKandidaten` (formulier)
  gebruikt dezelfde telling, zodat keuzelijst, snelkeuze en tabel hetzelfde getal laten zien. Geen nieuwe migratie.
- `src/app/beheer/verdeling/`: de tabel (`indeeltabel.tsx` zoekt, filtert en sorteert in de browser). `src/app/beheer/activiteiten/plekken.tsx`: groep in de keuzelijst en
  `Snelkeuze`. De keuzelijst is nu een gecontroleerd veld, zodat een tik op een pil hem bijwerkt.
- Het bliksemicoon is Phosphor `lightning` (MIT, dezelfde commit als de rest), in `scripts/maak-iconen.ts`.

## Wat nog open staat

- Bij veel meer leden is een filter op aantal handig; zoeken en de groep zijn er al.
- De snelkeuze staat op elk scherm dat de Rolbezetting toont (nieuw, bewerken, reeks); bij Excel-import en kopiëren van een seizoen
  worden plekken niet ingevuld, dus daar is geen snelkeuze.
