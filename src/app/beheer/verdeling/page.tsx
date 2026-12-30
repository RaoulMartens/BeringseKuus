import type { Metadata } from 'next';
import { z } from 'zod';

import { Kaart } from '@/components/kaart/kaart';
import { Schermkader } from '@/components/schermkader/schermkader';
import { eisBeheer } from '@/lib/beheer';
import { vandaagInNederland } from '@/lib/programma';
import { maakSupabase } from '@/lib/supabase/server';
import { maakIndeeltabel } from '@/lib/verdeling';
import { seizoenTitel } from '@/lib/vereniging';

import {
  leesAfmeldtelling,
  leesDiensten,
  leesGroepenPerLid,
  leesHuidigSeizoen,
  leesVerdelingsleden,
} from './gegevens';
import { Indeeltabel } from './indeeltabel';
import stijl from './verdeling.module.css';

export const metadata: Metadata = { title: 'Diensten en afmeldingen – Ledenplatform' };

/**
 * Diensten en afmeldingen (UC-012, bestuur 10-12-2026): één tabel voor het indelen. Per lid de groep, het aantal diensten dit seizoen, hoe vaak hij zich
 * afmeldde en de laatste en volgende dienst; sorteren op elke kolom, zoeken op naam, filteren op groep. Vervangt het raster "Wie is aan de beurt?" op
 * het beheeroverzicht en de lijst "Afmeldingen per lid". Alleen-lezen: het systeem telt, het bestuur beslist. `?seizoen=` is er voor de browsertests.
 */
export default async function DienstenEnAfmeldingen({
  searchParams,
}: {
  searchParams: Promise<{ seizoen?: string | string[] }>;
}) {
  await eisBeheer();
  const supabase = await maakSupabase();
  const gevraagd = z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .safeParse((await searchParams).seizoen);
  const seizoen = gevraagd.success ? gevraagd.data : await leesHuidigSeizoen(supabase);

  const [leden, diensten, groepen, afgemeld] = await Promise.all([
    leesVerdelingsleden(supabase),
    leesDiensten(supabase, seizoen),
    leesGroepenPerLid(supabase),
    leesAfmeldtelling(supabase, seizoen),
  ]);
  const rijen = maakIndeeltabel(
    leden.map((lid) => ({ ...lid, groepen: groepen.get(lid.id) ?? [] })),
    diensten,
    afgemeld,
    vandaagInNederland(new Date()),
  );
  const ledenIds = new Set(leden.map((lid) => lid.id));
  const ingedeeld = diensten.filter((dienst) => ledenIds.has(dienst.lidId)).length;
  const afmeldingen = rijen.reduce((som, rij) => som + rij.afgemeld, 0);
  const zonderDienst = rijen.filter((rij) => rij.diensten === 0).length;
  const groepnamen = [...new Set(rijen.flatMap((rij) => rij.groepen))].sort((a, b) =>
    a.localeCompare(b, 'nl'),
  );

  return (
    <Schermkader
      actief="beheer"
      titel="Diensten en afmeldingen"
      terug={{ href: '/beheer', tekst: 'Terug naar activiteiten' }}
      zijkolom={
        <Kaart titel={seizoenTitel(seizoen)} label>
          <dl className={stijl.totalen}>
            <div>
              <dt>Diensten ingedeeld</dt>
              <dd>{ingedeeld}</dd>
            </div>
            <div>
              <dt>Afmeldingen</dt>
              <dd>{afmeldingen}</dd>
            </div>
            <div>
              <dt>Leden nog zonder dienst</dt>
              <dd>{zonderDienst}</dd>
            </div>
          </dl>
          <p className={stijl.uitleg}>
            Elke werkdienst telt mee, ook als die nog komt of nog in een concept staat.
          </p>
        </Kaart>
      }
    >
      <Indeeltabel rijen={rijen} groepen={groepnamen} />
    </Schermkader>
  );
}
