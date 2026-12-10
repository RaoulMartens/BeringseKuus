import type { Metadata } from 'next';

import { Kaart } from '@/components/kaart/kaart';
import { Schermkader } from '@/components/schermkader/schermkader';
import { afgemeldTekst, maakAfmeldtotaal, seizoenTekst } from '@/lib/afmeldtotaal';
import { eisBeheer } from '@/lib/beheer';
import { dagTekst } from '@/lib/programma';
import { maakSupabase } from '@/lib/supabase/server';

import { leesHuidigSeizoen, leesVerdelingsleden } from '../verdeling/gegevens';
import stijl from './afmeldingen.module.css';

export const metadata: Metadata = { title: 'Afmeldingen per lid – Ledenplatform' };

/**
 * Afmeldingen per lid (bestuur, 10-12-2026): hoe vaak ieder lid zich dit seizoen heeft afgemeld, het vaakst bovenaan; een lid openklappen laat zien waarvoor. Telt de
 * gepubliceerde activiteiten van het seizoen, voorbij en komend. Alleen-lezen; bijwerken gaat per activiteit (Afmeldingen bijwerken).
 */
export default async function AfmeldingenPerLid() {
  await eisBeheer();
  const supabase = await maakSupabase();
  const seizoen = await leesHuidigSeizoen(supabase);

  const [leden, { data: activiteiten, error }] = await Promise.all([
    leesVerdelingsleden(supabase),
    supabase
      .from('activiteiten')
      .select('id, naam, datum')
      .eq('seizoen', seizoen)
      .eq('status', 'gepubliceerd')
      .order('datum')
      .limit(500),
  ]);
  if (error) throw new Error(`activiteiten niet te lezen: ${error.code ?? error.message}`);

  let afmeldingen: { lid_id: string; activiteit_id: string }[] = [];
  if (activiteiten.length > 0) {
    const { data, error: afmeldFout } = await supabase
      .from('afmeldingen')
      .select('lid_id, activiteit_id')
      .in(
        'activiteit_id',
        activiteiten.map((a) => a.id),
      )
      .limit(10000);
    if (afmeldFout) throw new Error(`afmeldingen niet te lezen: ${afmeldFout.code ?? afmeldFout.message}`);
    afmeldingen = data;
  }

  const regels = maakAfmeldtotaal(
    leden,
    activiteiten,
    afmeldingen.map((a) => ({ lidId: a.lid_id, activiteitId: a.activiteit_id })),
  );
  const totaal = regels.reduce((som, r) => som + r.activiteiten.length, 0);

  return (
    <Schermkader
      actief="beheer"
      titel="Afmeldingen per lid"
      datum={`Seizoen ${seizoenTekst(seizoen)}`}
      terug={{ href: '/beheer', tekst: 'Terug naar beheer' }}
    >
      <Kaart titel={`${totaal} afmeldingen, ${leden.length} leden`} label lijst>
        {regels.length === 0 ? (
          <p className={stijl.leeg}>Er zijn nog geen leden.</p>
        ) : (
          <ul className={stijl.lijst}>
            {regels.map(({ lid, activiteiten: lijst }) => (
              <li key={lid.id}>
                <details className={stijl.rij}>
                  <summary className={stijl.kop}>
                    <span className={stijl.naam}>
                      {lid.voornaam} {lid.achternaam}
                    </span>
                    <span className={lijst.length === 0 ? stijl.nul : stijl.aantal}>
                      {afgemeldTekst(lijst.length)}
                    </span>
                  </summary>
                  {lijst.length > 0 && (
                    <ul className={stijl.activiteiten}>
                      {lijst.map((a) => (
                        <li key={a.id}>
                          <span className={stijl.datum}>{dagTekst(a.datum).lang}</span> {a.naam}
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              </li>
            ))}
          </ul>
        )}
      </Kaart>
    </Schermkader>
  );
}
