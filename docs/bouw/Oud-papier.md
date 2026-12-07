# Oud papier automatisch (UC-014)

Het systeem maakt elke eerste vrijdag en zaterdag van de maand (het hele jaar, ook buiten het seizoen) een concept
"Oud papier" aan, 12 maanden vooruit. De beheerder ziet ze in het gewone overzicht en maakt ze af (tijden, indelen,
publiceren).

## Hoe het werkt

- De taken-Worker (`taken/worker.ts`) draait elke nacht om 03:00 UTC (`taken/wrangler.jsonc`) en roept de databasefunctie
  `oud_papier_aanmaken` aan (migratie `20261127100000_oud_papier.sql`, tests `supabase/tests/database/oud_papier.test.sql`).
  Alleen `service_role` mag die functie aanroepen.
- **Concept (BA-10):** een concept geeft geen bericht aan leden (R18); pas bij publiceren is het zichtbaar.
- **Zo goed mogelijk gevuld:** verzameltijd, starttijd, eindtijd, locatie, doelgroep, het aantal plekken per rol en de
  eindverantwoordelijke komen van de dichtstbijzijnde volledig ingevulde oud-papierdag op dezelfde weekdag (vrijdag van
  vrijdag, zaterdag van zaterdag; eerst eentje ervoor, anders erna). De eindverantwoordelijke wordt alleen overgenomen als die
  nog actief lid is (geen extern en geen beheeraccount). De andere plekken blijven leeg: wie er staat is het indelen, met
  "Wie is aan de beurt?".
- **Er is nog geen voorbeeld?** Dan wordt het concept kaal (alleen datum en een lege eindverantwoordelijke-plek). Vul één
  vrijdag en één zaterdag in en publiceer of bewaar die; de concepten die daarna worden aangemaakt volgen het voorbeeld.
  Bestaande kale concepten worden niet achteraf aangepast.
- **Nooit dubbel (R36):** de tabel `oud_papier_aangemaakt` onthoudt per datum dat het systeem die heeft aangemaakt, ook als de
  beheerder het concept daarna verwijdert of verplaatst. Staat er op een dag al een oud-papieractiviteit, dan slaat het die
  dag over. Een andere dag (feestdag) pas je per concept aan of verwijder je.
- In het wijzigingenlog staat de aanmaker als "het systeem" (geen lid).

## Niet

De herinnering een week van tevoren en de melding op de dag zelf (FO 6, 11) zijn apart werk.

## Aanzetten

Niets te doen: bij de eerstvolgende uitrol krijgt de taken-Worker de tweede trigger, en de eerste run maakt de concepten aan.
Een run met `select public.oud_papier_aanmaken();` in de SQL-editor van Supabase doet hetzelfde direct. Bij een eerste run
zonder voorbeeld: eerst een vrijdag en zaterdag met de hand invullen en dan pas runnen, of verwijder de kale concepten en
laat de taak ze nog eens aanmaken (de lijst `oud_papier_aangemaakt` moet dan ook leeg: `delete from public.oud_papier_aangemaakt;`).

## Het schema importeren (bestuur, 7-12-2026)

Het bestuur houdt een Excel-rooster bij met per datum wie er aan de beurt is. Dat gaat er in één keer in: Beheer, Meerdere aanmaken, **Oud papier-schema importeren**
(`/beheer/activiteiten/bulk/oud-papier`).

- **Het bestand:** het laatste tabblad wordt gelezen. Rij 2 heeft het jaar in A2 en vanaf kolom C de datums ("za 7 feb", "vr 31jul"; loopt de volgorde van de maanden terug, dan is het volgende jaar begonnen);
  vanaf rij 4 staat per persoon de voornaam in kolom A, de achternaam in kolom B en een x onder elke datum waarop die persoon aan de beurt is. Het bestand blijft in de browser; alleen de regels gaan naar de database.
- **De controle** (de proef van `oud_papier_schema_importeren`, schrijft niets): per datum wie wordt ingedeeld, welke namen geen lid zijn (die worden een externe helper, één keer per naam), en wat wordt overgeslagen
  (een dag die al is geweest, iemand die al bij die dag staat, een naam die twee keer voor dezelfde dag staat). Een regel met een fout houdt alles tegen.
- **Indelen:** een dag zonder oud-papieractiviteit wordt aangemaakt als concept, met de gegevens van het voorbeeld (zoals de nachtelijke taak; de dag komt ook in `oud_papier_aangemaakt`, zodat de taak hem niet nog eens maakt).
  De rol is **oud papier ophalen**: een lege plek van die rol wordt gevuld, anders komt er een plek bij. Namen zoeken gaat op voor- en achternaam, zonder te letten op hoofdletters en spaties; een lid gaat voor een externe helper.
- **De kop van het bestand:** staat daar "Aanvang 9.00 uur bij Kesselke (Van der Linden)", dan worden die starttijd en locatie ingevuld bij elk komend oud-papierconcept dat ze nog mist (`oud_papier_standaard_zetten`; wat er al staat, blijft). De eindtijd staat niet in het bestand en vul je zelf in.
- **Log:** één regel per activiteit ("N uit het oud papier-schema ingedeeld"); het wijzigingenlog toont ze bij Activiteiten.
- Migratie `20261207120000_oud_papier_schema.sql`; tests `supabase/tests/database/oud_papier_schema.test.sql`, `src/lib/oudpapierimport.test.ts` en `e2e/bestuur.spec.ts`.

## Lege plekken aanvullen (bestuur, 7-12-2026)

Wat na het rooster nog leeg is (dagen die niet in het bestand staan), kan het systeem vullen: Beheer, Meerdere aanmaken, Oud papier-schema importeren, **Lege plekken aanvullen**
(`/beheer/activiteiten/bulk/oud-papier/aanvullen`). Het scherm toont eerst het voorstel; pas "Aanvullen" schrijft.

- **Wat:** lege plekken van de rol oud papier ophalen (of werker, zoals de nachtelijke taak die kopieert) bij concepten van vandaag of later. Een gepubliceerde activiteit blijft ongemoeid (een wijziging daar geeft een mail).
- **Wie:** per plek, in volgorde van datum, het lid met de minste werkdiensten dit seizoen (dezelfde teller als "Wie is aan de beurt?", inclusief wat in deze ronde al is gekozen); bij gelijk de volgorde van de naam.
- **Wie niet:** externe helpers en het beheeraccount, leden buiten de doelgroep van de activiteit, wie al bij die activiteit staat, en wie de dag ervoor of erna ook oud papier heeft (een vrijdag en zaterdag gaan niet naar dezelfde persoon). Past er niemand, dan blijft de plek leeg en wordt dat gemeld.
- **Kale concepten:** een concept dat nog gegevens mist (de nachtelijke taak had toen nog geen dag met tijd en locatie als voorbeeld) krijgt eerst verzameltijd, starttijd, eindtijd, locatie, doelgroep, eindverantwoordelijke (als die nog actief lid is) en de lege plekken van de dichtstbijzijnde oud-papierdag met starttijd en locatie op dezelfde weekdag. Wat al is ingevuld, blijft staan. Heeft nog geen enkele dag een starttijd en locatie, dan zet het importeren van het rooster die eerst (zie hieronder).
- **Proef:** de proef doet dezelfde stappen en draait ze terug, zodat het voorstel precies klopt met wat "Aanvullen" doet (migratie `20261207140000_oud_papier_kaal_aanvullen.sql`).
- **Volgorde:** eerst het rooster importeren, dan aanvullen; zo staat wie in het rooster zit er al, en telt dat mee voor wie het minst aan de beurt is.
- Migratie `20261207130000_oud_papier_aanvullen.sql` (`oud_papier_aanvullen(p_proef)`); tests `supabase/tests/database/oud_papier_aanvullen.test.sql`; één logregel per activiteit ("N plekken automatisch aangevuld").

## Publiceren zonder eindtijd en eindverantwoordelijke (7-12-2026)

Oud papier heeft geen eindtijd en geen eindverantwoordelijke nodig om te publiceren: een starttijd en een locatie volstaan. Voor alle andere activiteiten blijft R21 gelden. Het staat in migratie `20261207160000_oud_papier_zonder_einde.sql`: de controle in de tabel (`publiceren_vereist_tijden_en_locatie`), `activiteit_opslaan` en `beheeroverzicht` (geen taak "eindtijd" of "eindverantwoordelijke" bij oud papier). Het formulier toont dan geen sterretje bij die velden en het statuspaneel noemt ze niet.
