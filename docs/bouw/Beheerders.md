# Beheerders: activeren, herstellen, intrekken

Wie beheer mag doen, bepaalt de database (`intern.is_beheerder()`, `Datamodel-fase-1.md` punt 3). Dit is de handleiding
voor wie dat regelt. Tot fase 4 (ledenbeheer) heeft een bestuurslid met beheerrechten **geen** schermen om dit voor een
ander te doen: "een andere beheerder" betekent in de praktijk iemand met toegang tot het Supabase-dashboard van het
project (de bouwer en de tweede persoon uit `Bouwbesluiten` 5.2 punt 5). Dat account is dus de echte sleutel: zet MFA
aan op elk Supabase-account met toegang, en geef die toegang aan niet meer dan twee mensen.

**Voer de stappen alleen uit na een controle van wie je voor je hebt**: wie dit doet, geeft iemand toegang tot alle
ledengegevens. De controle is persoonlijk, of via een telefoongesprek met iemand wiens stem je kent; niet via mail of
chat, want dat is precies het kanaal van de aanvaller die hier wordt tegengehouden.

## In de app (sinds 10-11-2026)

Beheerders maken, bevestigen en intrekken kan in de app: **Beheer, kaart "Beheerders"** (`/beheer/beheerders`). Dat is dezelfde procedure
als hieronder met SQL, en dezelfde regels (`is_beheerder()` en `beheerstatus()` zijn niet veranderd); het werk zit in vijf databasefuncties
(migratie `20261110150000_beheerders_beheren.sql`) en schermen met een eigen bevestigingspagina per handeling. De SQL hieronder blijft de
terugvalroute, bijvoorbeeld als er geen beheerder meer is die kan inloggen.

1. **Beheerder maken.** Een beheerder kiest een lid (alleen actieve leden met een inlogaccount die nog geen beheerder zijn) en bevestigt. Het lid
   is dan beheerder met `beheerder_sinds` op het moment van nu. Er gaat **geen bericht** uit: zeg het het lid zelf.
2. **Het lid stelt een app in** bij het eerstvolgende bezoek aan Beheer (`/mfa/instellen`). Het overzicht toont het lid als "Moet nog een app instellen".
3. **Toegang bevestigen.** Zodra de app er is, staat het lid onder "Vraagt aandacht". De bevestigpagina toont de **naam van de app, het moment van instellen
   en het aantal apps**: dezelfde dingen die "Bevestigen: wat je controleert" hieronder laat nalezen. **Doe die controle ook hier**: vraag het
   lid zelf, liever persoonlijk of telefonisch dan per mail of chat. Pas dan "Toegang bevestigen".
4. **Intrekken.** "Rechten intrekken" zet `is_admin` uit en koppelt de apps van het lid los. Het lid blijft lid met diensten en groepen.

**Wat de functies extra doen, boven wat de SQL hieronder doet** (de lessen uit deze handleiding, nu afgedwongen):

- _Maken_ wist bestaande apps van dat lid. Een app die er al staat, is van vóór `beheerder_sinds` en zou meteen tellen, zonder bevestiging.
- _Bevestigen_ eist de app die op het scherm stond (`p_app_id`): is er intussen een andere bijgekomen, dan wordt er niets bevestigd. Het eist ook
  **precies één** geverifieerde app, en wist niet-geverifieerde apps, zoals het SQL-fragment hieronder.
- Je kunt jezelf niet maken, bevestigen of intrekken. Daardoor blijft er altijd minstens één beheerder over: de aanroeper.
- Een advisory lock zet gelijktijdige wijzigingen achter elkaar; twee beheerders die elkaar tegelijk intrekken, laten dus niet niemand over.
- Alles staat in `wijzigingen_log` via de bestaande triggers (`beheer_aangezet`, `beheerder_sinds_gewijzigd`, `beheer_uitgezet`), met de beheerder als `door_lid_id`.

**Grens.** Wie in de app een beheerder kan maken, kan dat voor elk lid met een account: de vertrouwensregel blijft de controle bij het bevestigen. Wil de vereniging
dat alleen een aangewezen tweede persoon beheerders mag maken, dan is dat een aanpassing van `beheerder_maken` (open punt in `UX-FLOWS.md`).

## De regel in één zin

Beheer werkt voor wie `is_admin` heeft, een authenticator-app heeft ingesteld **vóór** het moment waarop `beheerder_sinds`
staat, en in deze sessie een code van die app heeft ingevoerd, niet langer dan 12 uur geleden en van ná het instellen van
de app.

De volgorde is bewust: een app die iemand ná `beheerder_sinds` instelt, telt pas als een beheerder dat bevestigt. Wat
die bevestiging waard is, hangt af van wat de beheerder controleert (hieronder, "Bevestigen: wat je controleert").

## Bevestigen: wat je controleert

Een aanvaller die de inloglink van een bestuurslid in handen heeft, kan zelf een app instellen. De bevestiging is het
moment waarop dat wordt gestopt, en dat werkt alleen als de beheerder iets controleert:

1. Laat het bestuurslid de pagina "Je app is ingesteld" openen (`/mfa/wacht`) en de **naam van de app** en het
   **moment waarop hij is ingesteld** voorlezen, of aan de telefoon vertellen. Heeft hij niet net zelf een app ingesteld,
   bevestig dan niet; ga naar "Een aanval vermoed" hieronder.
2. Vergelijk dat met wat Supabase heeft (SQL Editor):

   ```sql
   select f.id, f.friendly_name, f.status, f.created_at
     from auth.mfa_factors f
     join public.leden l on l.auth_user_id = f.user_id
     join public.leden_prive p on p.lid_id = l.id
    where p.email = '…';   -- het e-mailadres van het bestuurslid
   ```

   Er moet **precies één** bevestigde app (`verified`) staan, met dezelfde naam en (vrijwel) hetzelfde moment. Staat er
   een tweede of een onbekende, bevestig dan niet.

   Staat er ook een **niet-bevestigde** app (`unverified`), haal die dan eerst weg. Hij is er al, en wie hem later alsnog
   bevestigt, krijgt een app waarvan het aanmaakmoment van vóór de bevestiging is: die telt dan mee zonder dat een
   beheerder hem heeft gezien.

   ```sql
   delete from auth.mfa_factors
    where status = 'unverified'
      and user_id = (select l.auth_user_id from public.leden l
                       join public.leden_prive p on p.lid_id = l.id where p.email = '…');
   ```
3. Pas dan bevestigen (`beheerder_sinds` ná de app):

   ```sql
   update public.leden_prive set beheerder_sinds = now() where email = '…';
   ```

Zoek een lid altijd op het e-mailadres uit `leden_prive`, niet op naam: twee leden kunnen dezelfde naam hebben.

## Een lid aanmaken

Tot fase 4 (ledenbeheer) kan dat alleen met het dashboard en SQL. Een lid is **drie dingen**: een inlogaccount, een rij
in `leden` en een rij in `leden_prive`. Een inlogaccount alleen is geen lid: het platform kent het adres dan niet.

Lokaal (verzonnen leden): `npm run lid:lokaal -- iemand@example.com --naam "Voornaam Achternaam"` (README, "Lokaal draaien").

**Meerdere leden, met telefoon, groepen en aanmerkingen (de pilot):** `npm run leden:zet`, met een lijst uit Excel. Dat maakt het inlogaccount
en beide rijen voor je, zet de rest, en heeft een proef vóór het doorvoert. Procedure: `Pilotleden.md`. De stappen hieronder zijn voor één lid met
SQL; ze zetten geen telefoonnummer en geen groepen.

Online, één lid:

1. Supabase, Authentication, Users, *Add user* met het e-mailadres, *Auto Confirm* aan, zonder wachtwoord te gebruiken.
2. SQL Editor, met het e-mailadres en de naam ingevuld (één keer uitvoeren; het faalt als het account ontbreekt):

   ```sql
   with account as (select id from auth.users where email = '…'),
        nieuw as (
          insert into public.leden (auth_user_id, voornaam, achternaam, type)
          select id, '…', '…', 'lid' from account
          returning id
        )
   insert into public.leden_prive (lid_id, email) select id, '…' from nieuw;
   ```

3. Controle: `select l.voornaam, l.achternaam, p.email, p.is_admin from public.leden l join public.leden_prive p on p.lid_id = l.id where p.email = '…';` geeft
   precies één rij.

Echte leden in het ontwikkelproject: nooit, behalve met een schriftelijke uitzondering (doel, toestemming van die persoon
en einddatum) in `docs/bouw/Afname-fase-1.md`. Het ontwikkelproject is het gratis plan, zonder back-ups.

## Een nieuwe beheerder activeren

1. Het bestuurslid is lid in het systeem: zie "Een lid aanmaken" hieronder (vanaf fase 4: ledenbeheer).
2. Voer de controle uit zoals hierboven (stap 2), ook als er nog geen app hoort te staan: `/mfa/instellen` is voor elk
   ingelogd lid te openen, en een app die er al staat, telt straks als "van vóór" en heeft dan **geen** bevestiging. Staat
   er een onbekende app, haal die weg (zie "Toestel kwijt", stap 3).
3. Zet het beheer aan. De trigger zet `beheerder_sinds` op het moment van nu:

   ```sql
   update public.leden_prive set is_admin = true where email = '…';
   ```

4. Het bestuurslid logt in met de link in de mail en opent Beheer. Het platform stuurt hem naar "Beheer beveiligen"
   (`/mfa/instellen`): een authenticator-app installeren, de QR-code scannen en de eerste code invoeren. Daarna staat er
   "Je app is ingesteld"; beheer is nog dicht, want deze app is van ná `beheerder_sinds`.
5. **Bevestigen**, zoals hierboven.
6. Het bestuurslid opent Beheer opnieuw en vult de code uit zijn app in.

## Nooit een `beheerder_sinds` in de toekomst

De trigger zet `beheerder_sinds` op het moment van nu. Zet het **nooit** met de hand op een tijdstip in de toekomst. Dan
telt elke app die het lid daarvóór instelt als "van vóór", en is zonder bevestiging door een andere beheerder
meteen beheer mogelijk: wie de inloglink heeft, stelt zelf een app in en is volledig beheerder (gevonden in de review van
fase 1, F1-02). De eerste kijkdag met de opdrachtgever gebruikte dit als snelle route voor één account; dat gaat terug naar
`now()` zodra zijn app is ingesteld en de controle onder "Bevestigen" is gedaan. Alleen lokaal staat in de seed een
beheerder met een tijdstip in de toekomst, voor de tests. Een database-vangnet hiertegen komt in een eigen migratie; tot
die er is, controleert de beheerder dit na elke wijziging:

```sql
select p.email, p.beheerder_sinds from public.leden_prive p where p.beheerder_sinds > now();   -- moet leeg zijn
```

## Toestel kwijt of nieuwe telefoon

Het bestuurslid kan zichzelf niet herstellen; dat is bewust (zelfde reden als hierboven). Tot fase 4 kan alleen iemand met
toegang tot het Supabase-dashboard dit uitvoeren; de schermen zeggen daarom "de beheerder van het platform", niet "een
ander bestuurslid".

**Is de telefoon gestolen, en niet alleen kwijt of kapot?** Dan heeft de dief misschien ook de mailbox. Volg dan eerst
"Een aanval vermoed" hieronder (`is_admin` uit, mailbox beveiligen) en begin pas daarna met de stappen hier. Anders kan hij
na stap 3 met een nieuwe inloglink als eerste een nieuwe app instellen; alleen de controle bij "Bevestigen" houdt hem dan
nog tegen.

1. Controleer dat het echt dit bestuurslid is (bel, of spreek af).
2. **Beëindig alle sessies van dit lid.** Een gestolen telefoon kan een open sessie met een goede code hebben. Een code
   van vóór de nieuwe app telt sinds PR 23 niet meer, maar de sessie beëindigen is de betere maatregel. Dashboard:
   Authentication, Users, de gebruiker, *Sign out user*; of in SQL:

   ```sql
   delete from auth.sessions where user_id = (select l.auth_user_id from public.leden l
     join public.leden_prive p on p.lid_id = l.id where p.email = '…');
   ```

3. Haal de oude app los. Het dashboard (Authentication, Users, de gebruiker, MFA-factoren, verwijderen) is de
   voorkeursroute en beëindigt de sessies van die app zelf. In SQL kan het ook en dat is online geprobeerd en werkt
   (30-10-2026, `hosting.md` stap 14):

   ```sql
   delete from auth.mfa_factors where user_id = (select l.auth_user_id from public.leden l
     join public.leden_prive p on p.lid_id = l.id where p.email = '…');
   ```

4. Het bestuurslid logt in met de mail en stelt een nieuwe app in. Tot die bevestigd is, werkt alles als lid.
5. **Bevestigen**, zoals hierboven.

## Een aanval vermoed

Krijgt een bestuurslid mails met inloglinks die hij niet heeft aangevraagd, of staat er een app die hij niet kent:
beëindig alle sessies van het lid, haal alle apps weg (stappen 2 en 3 hierboven), zet `is_admin` uit tot hij zijn
mailbox heeft beveiligd, en begin dan opnieuw. Een bestuurslid meldt zulke mails altijd bij de beheerder; zet dat in de
afspraken met het bestuur.

## Iemand laten inloggen zonder mailserver (tijdelijk)

Als de normale mailverzending nog niet werkt, kan een beheerder voor de ontwikkelproef een link maken zonder mail.
Een werkende SMTP-provider (nu Postmark) gebruikt de normale codestap (zie `Inloggen.md`). Voor een kijkdag met de opdrachtgever kan de beheerder een eenmalige inloglink maken en privé
doorsturen. **Alleen voor het ontwikkelproject en alleen voor een lid dat je kent; dit is geen vervanging van de mail.**

1. Het lid bestaat: Supabase, Authentication, Users, *Add user* (met *Auto Confirm*) en de rij in `leden` en `leden_prive`
   (zie "Een nieuwe beheerder activeren", stap 1 en 3).
2. In Ubuntu, in de map van de repository: `node scripts/maak-inloglink.ts naam@example.com`. Het programma vraagt om
   het adres van het project, het adres van de site en de geheime sleutel (*API Keys* in Supabase). De sleutel typ je
   verborgen in; hij komt nergens terecht. Sluit het venster daarna.
3. Het toont een link die één keer werkt, binnen de geldigheid die bij Auth is ingesteld. Stuur hem **privé** aan dat ene lid (een berichtje, geen groep en geen
   mail). Wie de link opent, is dat lid; een mailprogramma of chat dat de link vooraf opent, verbruikt hem niet (de pagina
   wacht op een klik op **Inloggen**).
4. Na het inloggen blijft het lid op dat apparaat ingelogd. Voor een nieuw apparaat, of na uitloggen, maak je een nieuwe
   link. Bevestig de beheerder zoals hierboven (de app instellen en daarna `beheerder_sinds`).

De sleutel geeft volledige toegang tot het project: bewaar hem alleen in je wachtwoordmanager, plak hem niet in chats of
bestanden, en vervang hem (Supabase, API Keys) als hij ooit ergens verkeerd terechtkomt. Zodra de mail naar leden werkt
(`Fase-1-plan` 2.7: eigen domein), vervalt deze route.

## Beheer intrekken

`update public.leden_prive set is_admin = false where email = '…';` Dit werkt direct, ook in een lopende sessie (de
database leest het bij elke aanvraag). `beheerder_sinds` wordt dan leeg. Beëindig ook de sessies als iemand het bestuur
verlaat.

## Wat er in de database te zien is

`public.beheerstatus()` is bedoeld voor de app: het leest de sessie van wie belt. In de SQL Editor ben je `postgres` en
geeft het `geen_lid`; controleer dus met de pagina zelf. De statussen:

| Status | Betekent | Scherm |
|---|---|---|
| `geen_lid` | geen actief lid | inloggen |
| `geen_beheerder` | lid zonder `is_admin` | "Dit is alleen voor het bestuur" |
| `mfa_instellen` | beheerder zonder bevestigde app | app instellen |
| `wacht_op_bevestiging` | app van ná `beheerder_sinds` | wachten op bevestiging |
| `code_nodig` | app in orde, geen (recente) code | code invoeren |
| `ok` | beheer | beheer |

## Bekende grenzen (pilot)

- **Codes raden.** De rem van Supabase op foute codes is per IP-adres, en een uitdaging blijft na een foute code bruikbaar
  (de app maakt per poging een nieuwe). Wie de inloglink van een bestuurslid heeft, kan buiten de app om gokken, met
  meerdere adressen sneller. Geaccepteerd voor de pilot: de aanvaller heeft de mailbox al nodig, het doelwit is klein, en
  de afweging staat in `Datamodel-fase-1.md` punt 3. Vóór de pilot meten we online wat de rem is (`hosting.md` stap 14).
- **Eén beheerder.** Zolang er één beheerder is, kan die zichzelf niet laten bevestigen door een tweede. De bouwer doet
  het met het dashboard; dat is de afspraak tot er een tweede beheerder is (pilotcheck, `Bouwbesluiten` 5.2).
- **Geen bevestiging vooruit.** De database weigert een `beheerder_sinds` in de toekomst (`beheerder_sinds_toekomst`):
  je kunt een bevestiging dus niet "alvast" geven voor een app die nog moet komen. Bevestig altijd ná het instellen.
- **Het auditspoor van beheerrechten** (`wijzigingen_log`: `beheer_aangezet`, `beheer_uitgezet`,
  `beheerder_sinds_gewijzigd`, `beheer_verwijderd`) laat zien wat er is gebeurd, maar bewijst niets tegenover wie het
  dashboard van het project heeft: die kan het spoor ook wissen. Wie het dashboard heeft, wordt dus vertrouwd. Bij een
  wijziging in het dashboard of met de sleutel van een script is ook niet te zien wie het deed (`door_lid_id` is dan
  leeg).

## Vaste BOB-plek (7-12-2026)

Elke activiteit heeft één BOB-plek, net als de eindverantwoordelijke: een trigger (`bob_plek_bij_nieuwe_activiteit`) maakt hem aan bij het aanmaken, behalve bij oud papier. Hij is leeg tot iemand wordt ingedeeld en hoeft niet gevuld te zijn om te publiceren. BOB is geen rol meer die je toevoegt (`roltypen.toevoegbaar`); de laatste BOB-plek kan niet worden weggehaald, alleen leeggemaakt. Bestaande komende concepten en gepubliceerde activiteiten (niet oud papier) kregen er met migratie `20261207170000` een. In het formulier staat BOB vlak boven de eindverantwoordelijke; bij een nieuwe activiteit komt de keuze mee bij het eerste opslaan.
