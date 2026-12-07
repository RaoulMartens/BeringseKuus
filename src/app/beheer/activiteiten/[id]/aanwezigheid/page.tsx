import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';

import { Schermkader } from '@/components/schermkader/schermkader';
import { leesAanwezigheid, momentenVoor } from '@/lib/aanwezigheid';
import { eisBeheer } from '@/lib/beheer';
import { langeDag } from '@/lib/programma';
import { maakSupabase } from '@/lib/supabase/server';

import { Aanwezigheidslijst } from './aanwezigheidslijst';

export const metadata: Metadata = { title: 'Aanwezigheid – Ledenplatform' };

/**
 * Aanwezigheid bijhouden (bestuur, 7-12-2026): per activiteit vinkt het bestuur af wie er is, bij het vertrek van de bus naar de activiteit toe en bij het vertrek terug (zonder bus één
 * keer). Gemaakt voor een telefoon, met een tik per persoon; wat is aangevinkt gaat meteen naar de database (aanwezig_zetten).
 */
export default async function Aanwezigheid({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ van?: string }>;
}) {
  await eisBeheer();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();

  const supabase = await maakSupabase();
  const { data: activiteit, error } = await supabase
    .from('activiteiten')
    .select('id, naam, datum, bus_vertrektijd, status')
    .eq('id', id.data)
    .maybeSingle();
  if (error) throw new Error(`activiteit niet te lezen: ${error.code ?? error.message}`);
  // Zonder bus is er geen lijst: de kaart is er dan ook niet.
  if (!activiteit?.bus_vertrektijd) notFound();

  const { data, error: leesFout } = await supabase.rpc('aanwezigheid_lezen', {
    p_activiteit_id: activiteit.id,
  });
  if (leesFout) {
    console.error(`aanwezigheid niet te lezen: ${leesFout.code ?? leesFout.message}`);
    if (leesFout.code === 'BK001' && leesFout.message === 'geen_admin') redirect('/beheer');
    throw new Error('aanwezigheid niet te lezen');
  }

  const dag = langeDag(activiteit.datum);
  // Terug naar waar je vandaan kwam: de activiteit zoals een lid die ziet, of het bewerkscherm van het bestuur.
  const vanProgramma = (await searchParams).van === 'programma';
  return (
    <Schermkader
      actief="beheer"
      titel={`Aanwezigheid: ${activiteit.naam}`}
      datum={dag.charAt(0).toUpperCase() + dag.slice(1)}
      terug={{
        href: vanProgramma ? `/programma/${activiteit.id}` : `/beheer/activiteiten/${activiteit.id}`,
        tekst: `Terug naar ${activiteit.naam}`,
      }}
    >
      <Aanwezigheidslijst
        activiteitId={activiteit.id}
        momenten={momentenVoor(activiteit.bus_vertrektijd)}
        personen={leesAanwezigheid(data)}
      />
    </Schermkader>
  );
}
