// De kaart "Aanwezigheid" bij een activiteit (bestuur): per moment hoeveel mensen er zijn aangevinkt ("Heen 24 van 26"), en
// een rij die naar de lijst gaat om af te vinken. Zo is de teller van de bus terug te zien zonder de lijst te openen.

import { Kaart } from '@/components/kaart/kaart';
import { Lijst, Lijstrij } from '@/components/lijst/lijst';
import { leesAanwezigheid, momentenVoor, samenvatting } from '@/lib/aanwezigheid';
import { maakSupabase } from '@/lib/supabase/server';

export async function Aanwezigheidkaart({
  activiteitId,
  vanProgramma,
}: {
  activiteitId: string;
  /** De terug-link van de lijst gaat dan naar de activiteit in het programma in plaats van naar het bewerkscherm. */
  vanProgramma?: boolean;
}) {
  const supabase = await maakSupabase();
  const [{ data: activiteit }, { data, error }] = await Promise.all([
    supabase.from('activiteiten').select('bus_vertrektijd').eq('id', activiteitId).maybeSingle(),
    supabase.rpc('aanwezigheid_lezen', { p_activiteit_id: activiteitId }),
  ]);
  // Alleen bij een bus is er iets af te vinken (wie zit er in de bus); een vergadering of bal zonder bus heeft geen lijst (bestuur, 7-12-2026).
  if (!activiteit?.bus_vertrektijd) return null;
  if (error) console.error(`aanwezigheid niet te lezen: ${error.code ?? error.message}`);

  const regels = error ? [] : samenvatting(leesAanwezigheid(data), momentenVoor(activiteit.bus_vertrektijd));
  const href = `/beheer/activiteiten/${activiteitId}/aanwezigheid${vanProgramma ? '?van=programma' : ''}`;

  return (
    <Kaart titel="Aanwezigheid" label lijst>
      <Lijst>
        {regels.map((r) => (
          <Lijstrij key={r.moment}>
            {r.label}: {r.aangevinkt} van {r.totaal}
          </Lijstrij>
        ))}
        <Lijstrij href={href}>Aanwezigheid bijhouden</Lijstrij>
      </Lijst>
    </Kaart>
  );
}
