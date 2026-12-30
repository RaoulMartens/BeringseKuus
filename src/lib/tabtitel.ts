// De titel van het tabblad (WCAG 2.4.2): eerst waar je bent, dan het platform. Een scherm over één activiteit of één lid heet naar die
// activiteit of dat lid, zodat twee tabbladen en de geschiedenis van de browser uit elkaar te houden zijn.

import type { Metadata } from 'next';
import { unstable_rethrow } from 'next/navigation';

import { langeDag } from './programma';

export function tabtitel(deel: string): string {
  return `${deel} – Ledenplatform`;
}

/** "Bonte Avond, 15 januari": de naam met de dag erbij, want een naam komt vaker voor (twee Bonte Avonden, elke maand oud papier). */
export function activiteitTitel(activiteit: { naam: string; datum: string }): string {
  const dagEnMaand = langeDag(activiteit.datum).split(' ').slice(1).join(' ');
  return `${activiteit.naam}, ${dagEnMaand}`;
}

/**
 * De titel uit de database. Is er niets te lezen (het bestaat niet, of je mag het niet zien), dan de algemene titel: de pagina zelf
 * beslist wat iemand te zien krijgt, een titel mag dat niet verraden en een storing in de titel mag de pagina niet omgooien.
 */
export async function leesTabtitel(algemeen: string, lees: () => Promise<string | null>): Promise<Metadata> {
  try {
    return { title: tabtitel((await lees()) ?? algemeen) };
  } catch (fout) {
    unstable_rethrow(fout); // redirect() en notFound() van Next zijn geen storing
    return { title: tabtitel(algemeen) };
  }
}
