import type { Metadata } from 'next';

import { Schermkader } from '@/components/schermkader/schermkader';
import { eisBeheer } from '@/lib/beheer';

import { Oudpapierimport } from './oudpapierimport';

export const metadata: Metadata = { title: 'Oud papier-schema importeren – Ledenplatform' };

/**
 * Het oud papier-schema importeren (bestuur, 7-12-2026): het Excel-rooster met per datum wie er aan de beurt is. Het bestand wordt in de browser gelezen; de database zoekt de namen en
 * deelt in. Zie oudpapierimport.tsx.
 */
export default async function OudPapierSchema() {
  await eisBeheer();
  return (
    <Schermkader
      actief="beheer"
      titel="Oud papier-schema importeren"
      terug={{ href: '/beheer/activiteiten/bulk', tekst: 'Terug naar meerdere aanmaken' }}
    >
      <Oudpapierimport />
    </Schermkader>
  );
}
