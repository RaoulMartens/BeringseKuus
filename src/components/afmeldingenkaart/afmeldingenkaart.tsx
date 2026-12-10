// De kaart "Afmeldingen" bij een gepubliceerde activiteit (bestuur): hoeveel leden zich hebben afgemeld, en een rij naar de lijst om dat bij te werken, ook achteraf.

import { Kaart } from '@/components/kaart/kaart';
import { Lijst, Lijstrij } from '@/components/lijst/lijst';
import { leesAfmeldingen, telAfgemeld } from '@/lib/afmeldingenbeheer';
import { maakSupabase } from '@/lib/supabase/server';

export async function Afmeldingenkaart({ activiteitId }: { activiteitId: string }) {
  const supabase = await maakSupabase();
  const { data, error } = await supabase.rpc('afmeldingen_lezen', { p_activiteit_id: activiteitId });
  if (error) console.error(`afmeldingen niet te lezen: ${error.code ?? error.message}`);
  const leden = error ? [] : leesAfmeldingen(data);

  return (
    <Kaart titel="Afmeldingen" label lijst>
      <Lijst>
        {!error && <Lijstrij>{telAfgemeld(leden)} afgemeld</Lijstrij>}
        <Lijstrij href={`/beheer/activiteiten/${activiteitId}/afmeldingen`}>Afmeldingen bijwerken</Lijstrij>
      </Lijst>
    </Kaart>
  );
}
