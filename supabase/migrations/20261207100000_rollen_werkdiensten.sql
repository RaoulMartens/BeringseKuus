-- Drie rollen erbij op verzoek van het bestuur (7-12-2026): opruimer, oud papier ophalen en eten verzorgen. Het bestuur kiest ze bij "Plek toevoegen", een lid
-- kan ze overdragen zoals het andere werk. Ze komen na het werk dat al in de lijst staat en voor de BOB.
--
-- Wat in het overzicht "Wie is aan de beurt?" meetelt als dienst, staat in de app (src/lib/verdeling.ts, WERKDIENSTEN): de werkdiensten, dus niet de eindverantwoordelijke,
-- de BOB, de bak en eten verzorgen.
insert into public.roltypen (code, naam, ruilbaar_door_lid, alleen_admin, volgorde) values
  ('opruimer', 'Opruimer', true, false, 10),
  ('oud_papier_ophalen', 'Oud papier ophalen', true, false, 11),
  ('eten_verzorgen', 'Eten verzorgen', true, false, 12);
update public.roltypen set volgorde = 13 where code = 'bob';
