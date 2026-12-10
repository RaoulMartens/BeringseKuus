import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { Schermkader } from '@/components/schermkader/schermkader';
import { leesAfmeldingen } from '@/lib/afmeldingenbeheer';
import { eisBeheer } from '@/lib/beheer';
import { langeDag } from '@/lib/programma';
import { maakSupabase } from '@/lib/supabase/server';

import { Afmeldingenlijst } from './afmeldingenlijst';

export const metadata: Metadata = { title: 'Afmeldingen – Ledenplatform' };

/**
 * Afmeldingen bijwerken (bestuur, 10-12-2026): achteraf goedzetten wie zich had afgemeld, ook bij een activiteit die al geweest is. Een tik per lid; het gaat meteen naar de
 * database (afmelding_zetten). Alleen bij een gepubliceerde activiteit.
 */
export default async function Afmeldingen({ params }: { params: Promise<{ id: string }> }) {
  await eisBeheer();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await maakSupabase();
  const { data: activiteit, error } = await supabase
    .from('activiteiten')
    .select('id, naam, datum, status')
    .eq('id', id.data)
    .maybeSingle();
  if (error) throw new Error(`activiteit niet te lezen: ${error.code ?? error.message}`);
  if (activiteit?.status !== 'gepubliceerd') notFound();

  const { data, error: leesFout } = await supabase.rpc('afmeldingen_lezen', {
    p_activiteit_id: activiteit.id,
  });
  if (leesFout) {
    console.error(`afmeldingen niet te lezen: ${leesFout.code ?? leesFout.message}`);
    if (leesFout.code === 'BK001' && leesFout.message === 'geen_admin') redirect('/beheer');
    throw new Error('afmeldingen niet te lezen');
  }

  const dag = langeDag(activiteit.datum);
  return (
    <Schermkader
      actief="beheer"
      titel={`Afmeldingen: ${activiteit.naam}`}
      datum={dag.charAt(0).toUpperCase() + dag.slice(1)}
      terug={{ href: `/beheer/activiteiten/${activiteit.id}`, tekst: `Terug naar ${activiteit.naam}` }}
    >
      <Afmeldingenlijst activiteitId={activiteit.id} leden={leesAfmeldingen(data)} />
    </Schermkader>
  );
}
