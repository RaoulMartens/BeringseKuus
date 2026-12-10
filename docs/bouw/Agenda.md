# De agenda-koppeling (UC-008)

Gebouwd 08-12-2026. Migratie `20261209120000_agenda_feed.sql`, databasetest `agenda_feed.test.sql`, browsertest `e2e/agenda.spec.ts`.

## Wat het doet

- **Scherm `/agenda`** (ingang: de kaart "In je agenda" op Mijn diensten). Keuze: alle activiteiten of alleen je diensten. Knop voor de
  iPhone (`webcal://`-link: de telefoon vraagt of de agenda erbij mag) en voor Android (de toevoegpagina van Google Agenda op het web;
  **nog te testen op een echte Android**), en als terugval de link kopiëren.
- Het scherm zegt pas "Je agenda is gekoppeld, voor het laatst bijgewerkt: …" als de agenda-app de feed echt heeft opgehaald.
- **Nieuwe link maken** (link uitgelekt): de oude werkt meteen niet meer; je koppelt opnieuw.
- **De feed** `/agenda/<token>.ics` (met `?wat=diensten` alleen je diensten): de gepubliceerde activiteiten die je mag zien (doelgroep),
  vanaf twee weken terug, zonder de activiteiten waarvoor je bent afgemeld. Een afspraak begint bij het verzamelen; in de omschrijving
  staan verzamelen, bus, begin, je dienst en de notitie, met een link naar de activiteit. Agenda-apps verversen zelf (gevraagd: elk uur;
  een iPhone doet dat ongeveer zo, Google Agenda soms pas na een dag).

## Keuzes

- **Token in een eigen tabel** (`agenda_koppelingen`), niet in `leden_prive` (afwijking van Datamodel-fase-1): een beheerder leest elke
  rij van `leden_prive` en zou met het token de agenda van een ander lid kunnen ophalen. De tabel heeft geen leesrechten; alleen de
  functies `agenda_koppeling`, `agenda_token_vernieuwen` en `agenda_feed` raken hem aan. Het token staat er leesbaar in (Bouwbesluiten
  5.4), want het scherm toont de link opnieuw.
- **`agenda_feed` is de enige functie die anon mag uitvoeren** (de rechtentest is daarop aangepast): een agenda-app heeft geen sessie. De
  app-Worker krijgt zo geen beheersleutel van Supabase. Een onbekend token geeft niets prijs; de route geeft dan altijd dezelfde 404.
- De lessen uit proefroute 1 (Fase-0-plan 4): niets loggen, `Cache-Control: private, no-store`, vaste UID per activiteit
  met `SEQUENCE` (de versie) en `LAST-MODIFIED`, 503 bij een storing (anders gooit een agenda-app alles weg), het token via POST.
- De middleware slaat `/agenda/*.ics` over: geen sessie, geen doorverwijzing naar https.
- **Sinds 10-12-2026 ook over http** (besluit van de bouwer; draait "alleen https" uit proefroute 1 en review PR11-01 terug). De
  Android-knop (`render?cid=webcal://…`) liet Google de agenda toevoegen, maar Google haalt een webcal-abonnement over http op en kreeg
  een 404; `cid=https://…` weigert Google ("kan de agenda niet toevoegen"). Afweging: over http kan wie het verkeer tussen agenda-app
  en Cloudflare afluistert het token zien, en daarmee de alleen-lezen feed van één lid; "Nieuwe link maken" zet dat recht. De links
  die het scherm toont blijven https of webcal, en de rest van de site blijft https-only.

## Nog niet

- Een ingang vanuit het programma (alleen Mijn diensten nu).
- Een bevestigingspagina voor "Nieuwe link maken" (het ontwerp heeft er geen).
- De bak staat niet in "alleen mijn diensten" (zoals Mijn diensten).

## Het scherm volgens het ontwerp (09-12-2026)

Het eerste scherm was functioneel maar volgde het ontwerp niet (docs/visueel agenda, agenda-gelukt, agenda-android, agenda-gekoppeld). Nu:

- De keuze is een radiogroep van twee tegels met het aantal komende activiteiten ("9 komende"); op een telefoon onder elkaar.
- Een kaart per toestel die openklapt. De server leest de user-agent: op een iPhone staat de iPhone-kaart bovenaan en open en de
  Android-kaart dicht (en andersom); op een computer staan beide open. Android heeft onder een lijn de drie stappen en de link in
  een veld met de kopieerknop.
- Na een tik op "Zet in je agenda" volgt het scherm "Bevestig op je telefoon", na het kopiëren "Link gekopieerd" (`/agenda?stap=…`).
- Heeft de agenda-app de feed opgehaald, dan heet het scherm "Je agenda is gekoppeld", met wanneer en wat erin staat. Kies je iets
  anders, dan verschijnen de toestelkaarten om opnieuw te koppelen.
- Migratie `20261209130000_agenda_keuze`: de feed onthoudt wat de agenda-app ophaalt (`alleen_diensten`), en `agenda_koppeling`
  geeft de aantallen.
- Afwijking: de zin "Verandert er iets op de dag zelf, dan krijg je ook bericht" uit het ontwerp staat er niet; berichten per mail
  zijn nog niet aangezet.
