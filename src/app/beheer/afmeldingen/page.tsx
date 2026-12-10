import { redirect } from 'next/navigation';

import { eisBeheer } from '@/lib/beheer';

/** "Afmeldingen per lid" is opgegaan in "Diensten en afmeldingen" (10-12-2026); een oude link komt daar uit. */
export default async function AfmeldingenPerLid(): Promise<never> {
  await eisBeheer();
  redirect('/beheer/verdeling');
}
