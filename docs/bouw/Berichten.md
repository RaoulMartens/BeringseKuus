# Berichten per mail (O-1)

Het platform kan een lid per mail laten weten dat er iets verandert bij een gepubliceerde activiteit (R18, BA-4). Dit
document legt uit hoe het werkt, wat bewust niet, en hoe je het aanzet.

## Hoe het werkt

1. **De database zet berichten klaar.** Bij een wijziging van een gepubliceerde activiteit zet een trigger een regel in de
   tabel `berichten` (een postvak-uit). Dat gebeurt in dezelfde transactie als de wijziging: faalt de wijziging, dan staat
   er ook geen bericht. Migratie `20261117120000_berichten.sql`, tests `supabase/tests/database/berichten.test.sql`.
   **Velden en doelgroep samen:** de eerste keer dat een transactie een activiteit of zijn doelgroep aanraakt, bewaart de
   database de beginsituatie (`berichten_voor`). Aan het einde van de transactie (uitgestelde trigger) vergelijkt hij
   die met de eindsituatie. Zo hangt een bericht niet af van de volgorde waarin `activiteit_opslaan` velden en groepen
   schrijft, en weet de database ook wie de activiteit voorheen zag (ook als "iedereen" nul groepen betekent). Een
   activiteit die in dezelfde transactie is aangemaakt geeft niets.
2. **De taken-Worker verstuurt ze.** `taken/worker.ts` draait elke minuut (Cron Trigger) en doet dit:
   - **Oppakken** met de databasefunctie `claim_berichten` (alleen `service_role`): atomair (`for update skip locked`),
     dus twee runs tegelijk krijgen nooit dezelfde regels, en in hele groepen van één lid en één activiteit, zodat die in
     één mail kunnen. Het aantal pogingen telt hier, vóór het versturen. De functie zet ook op `mislukt` wat ouder is dan
     24 uur (`verlopen`) of vijf keer is opgepakt (`te_veel_pogingen`). Een oppak-vergrendeling loopt na tien minuten af.
   - **Opnieuw toetsen** vlak voor het versturen: een lid dat inactief is geworden of het beheeraccount is, en een
     activiteit die niet meer gepubliceerd of al afgelopen is, krijgt niets (status `overgeslagen`). Het bericht over een
     verwijderde activiteit gaat wel uit.
   - **Versturen** via Postmark, één mail per groep. Lukt het, dan `verstuurd`. Lukt het niet, dan blijft het bericht
     `wacht` met de foutcode; het komt terug zodra de vergrendeling afloopt, tot vijf pogingen.
   - Eén mislukte groep stopt de rest van de run niet. De leesopdrachten staan in stukken van 40 id's, zodat de URL kort
     blijft.
3. **Waarom een postvak-uit en niet direct mailen?** Een bericht gaat zo alleen uit als de wijziging echt is doorgevoerd,
   een storing bij Postmark kan een wijziging niet laten mislukken, en alleen de taken-Worker heeft de geheime sleutels
   (de app niet: `docs/hosting.md`, Geheimen).

## Wie krijgt wat

| Wat verandert | Wie krijgt een mail |
|---|---|
| Naam, datum, verzameltijd, begintijd, eindtijd, locatie, busplaats of bustijd, afmeld-deadline, minimaal aanwezig | Alle leden die de activiteit zien en zich niet hebben afgemeld |
| Iemand wordt ingedeeld | Dat lid ("Je staat ingedeeld als werker.") |
| Iemand wordt vervangen | Allebei: de oude ("niet meer ingedeeld") en de nieuwe |
| Iemand gaat van een plek af, of de plek wordt weggehaald | Dat lid |
| De doelgroep verandert | Wie de activiteit daardoor niet meer ziet |
| Een concept wordt gepubliceerd | De leden met een plek |
| Een gepubliceerde activiteit wordt verwijderd | De leden met een plek |

**Nooit:** een concept (R18), het type of het seizoen, een activiteit die al afgelopen is, de wijziger zelf (die weet het),
het beheeraccount, een inactief lid, een externe helper (geen adres), en een wijziging zonder verschil (opslaan zonder iets
te veranderen).

**Bewust nog niet:** het notitieveld. BA-4 zegt dat de beheerder zelf kiest of een notitie een bericht geeft; die keuze
(een vinkje bij het opslaan) is er nog niet, dus nu gaat er voor een notitie geen mail uit. Ook niet gebouwd: de stap
"Wie krijgt bericht" vóór het opslaan, en een mail aan het bestuur onder het minimum.

Wat er in een mail staat, is een regel per wijziging: "Begint: nu 19:30 (was 20:00)." De mail heeft een tekst- en een
HTML-versie, geen afbeeldingen en geen volglinks (`TrackOpens` uit, `TrackLinks` geen).

## Aanzetten (door de eigenaar van het Cloudflare-account)

De code staat online en de regels worden al klaargezet, maar er gaat **geen mail uit zolang de geheimen ontbreken**: een
run schrijft dan één regel in de logs en doet niets. Zo zet je het aan, eerst als proef.

1. **Supabase**, Project Settings, API Keys: maak een nieuwe secret key met de naam `berichten_taak`. Hij gaat om alle
   rechten heen: gebruik hem nergens anders en zet hem nooit bij de app-Worker. Kopieer hem niet naar een bestand of chat.
2. **Cloudflare**, Workers, `ledenplatform-taken`, Settings, Variables and Secrets. Voeg toe, allemaal van het type
   *Secret* (een variabele van het type *Text* haalt de volgende uitrol weg):
   - `SUPABASE_URL`: dezelfde project-URL als bij de app;
   - `SUPABASE_SECRET_KEY`: de key uit stap 1;
   - `POSTMARK_TOKEN`: het server-token van Postmark (hetzelfde als bij de uitnodiging; de oude is vervangen);
   - `BERICHT_AFZENDER`: het afzenderadres met naam, `Naam <adres>`, een adres waarvan het domein bij Postmark is
     geverifieerd;
   - `BERICHT_ONDERTEKENING`: de naam onder de mail, bijvoorbeeld de naam van de vereniging;
   - `SITE_URL`: het adres van de site (zonder slash achteraan);
   - **voor de proef:** `BERICHT_TEST_ADRES`: je eigen adres. Zolang dit gezet is, gaat **elke** mail naar dat adres met
     [TEST] in het onderwerp en krijgt geen lid iets. De berichten die in die tijd klaarstaan zijn dan wel verbruikt.
3. **Proef:** wijzig in beheer een gepubliceerde activiteit (bijvoorbeeld de begintijd) en wacht een minuut. Je krijgt de
   mail op het testadres. Controleer onderwerp, regels, datum en link. In Supabase, Table Editor, `berichten`: de regels
   staan op `verstuurd`. In Cloudflare, `ledenplatform-taken`, Observability: "berichten: N verstuurd".
4. **Echt aanzetten:** verwijder `BERICHT_TEST_ADRES`. Vanaf dan krijgen de leden de mails.
5. **Teksten in de app aanpassen** (nu zeggen ze nog "er gaat geen bericht uit"): `acties.ts` en de bevestigingspagina bij
   verwijderen, het formulier van een gepubliceerde activiteit, en de pagina na een overdracht (ruilen). Dat is een
   aparte wijziging, te doen op het moment dat de mail echt aan gaat; niet eerder, want de teksten moeten waar zijn.

## Herinnering voor oud papier (23-12-2026)

Wie bij het ophalen van oud papier is ingedeeld, krijgt vijf dagen van tevoren een mail (gevraagd door de opdrachtgever):
"Jij bent over 5 dagen aan de beurt om oud papier op te halen: vrijdag 5 februari. Je wordt om 13.00 uur verwacht bij
Kesselke. Succes en veel plezier!" Dag, verzameltijd (of anders de begintijd) en plek komen uit de activiteit. Migratie
`20261223130000`, tests `oud_papier_herinnering.test.sql` en `scripts/taken-oud-papier-herinnering.test.ts`.

- **Wanneer:** elke ochtend om 08:00 (Nederlandse wintertijd; de taak van 07:00 UTC), voor de gepubliceerde
  oud-papieracties op precies vijf dagen later. Alleen wie er dan op een plek staat, actief lid is, geen beheeraccount is en
  zich niet heeft afgemeld.
- **Nooit twee keer:** de database legt per lid per activiteit vast dat de herinnering is verstuurd (tabel
  `oud_papier_herinneringen`), vóór het versturen. Een mislukte mail (`mislukt` met de foutcode van Postmark) wordt niet
  opnieuw geprobeerd.
- **Schakelaar** `OUD_PAPIER_HERINNERING` bij de Worker `ledenplatform-taken` (type *Secret*, net als de andere). Niet gezet:
  er gebeurt niets. Los van `BERICHT_TEST_ADRES`: de gewone berichten veranderen er niet door.

Aanzetten:

1. **Kijken wie hem zou krijgen** (verstuurt niets): in Supabase, SQL Editor,
   `select datum, tijd, locatie, voornaam from public.oud_papier_herinneringen_voorbeeld(5);` (of een ander aantal dagen).
2. **Proefmail:** zet `OUD_PAPIER_HERINNERING` op `test` en `OUD_PAPIER_HERINNERING_TEST_ADRES` op je eigen adres. De volgende
   ochtend krijg je één mail met [TEST], voor de eerstvolgende oud-papieractie met iemand erop (binnen 31 dagen). Er wordt
   niets vastgelegd en geen lid krijgt iets.
3. **Aan:** zet `OUD_PAPIER_HERINNERING` op `aan` en verwijder het testadres. Vanaf de volgende ochtend krijgen de leden hem.
   Uitzetten: de schakelaar weghalen.

## Wat je ziet als het misgaat

- `mislukt` met fout `postmark_<code>`: Postmark weigerde (401: token fout; 422: afzenderadres niet geverifieerd of het
  adres klopt niet; 429: te veel mails). Los de oorzaak op en zet de regels terug op `wacht` in de Table Editor.
- `mislukt` met fout `geen_adres`: het lid heeft geen adres in `leden_prive`.
- `mislukt` met fout `verlopen`: de regel was ouder dan 24 uur toen de Worker hem zag (mail stond uit).
- `mislukt` met fout `te_veel_pogingen`: vijf keer opgepakt zonder `verstuurd` (Postmark weigerde steeds, of de Worker
  stopte telkens halverwege).
- `overgeslagen` met fout `lid_niet_meer_actief` of `activiteit_voorbij`: bij het versturen klopte het niet meer.
- Valt de verbinding weg tussen het versturen en het bijwerken van de status (ook na één herhaling), dan kan dat lid
  dezelfde mail nog een keer krijgen, hooguit tot het aantal pogingen op is (vijf). Dat is bewust het kleinere kwaad boven
  een mail die nooit aankomt; Postmark kent geen sleutel om dubbel versturen te voorkomen.
- De logs bevatten alleen aantallen en foutcodes, nooit namen, adressen of tekst.
