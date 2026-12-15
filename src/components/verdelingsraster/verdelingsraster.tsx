// De kaart "Bestuur: externe bijeenkomsten" op het beheeroverzicht (ontwerp admin-activiteiten, UX-FLOWS ronde 23, 15-12-2026). Wat voor
// iedereen geldt staat één keer onder de kop; per bestuurslid alleen de naam en de stand, en een tweede regel alleen als hij zich afmeldde.

import { Kaart } from '@/components/kaart/kaart';
import { Lijst, Lijstrij } from '@/components/lijst/lijst';
import { externStand, type ExternRij } from '@/lib/verdeling';

import stijl from './verdelingsraster.module.css';

interface ExternEigenschappen {
  rijen: ExternRij[];
  /** "Minimaal 3 per seizoen. 3 geweest, nog 4 gepland." */
  samenvatting: string;
}

/**
 * Hoeveel externe bijeenkomsten elk bestuurslid dit seizoen heeft bijgewoond (bestuur, 7-12-2026: minimaal 3). Alleen woorden en een
 * getal, geen kleur en geen blokkade; wie er 3 heeft staat er gewoon als "3 van 3".
 */
export function ExterneBijeenkomstenKaart({ rijen, samenvatting }: ExternEigenschappen) {
  return (
    <Kaart titel="Bestuur: externe bijeenkomsten" label ondertitel={samenvatting} lijst>
      <Lijst>
        {rijen.map((rij) => (
          <Lijstrij key={rij.lidId}>
            <span className={stijl.rij}>
              <span className={stijl.wie}>
                <strong className={stijl.naam}>{rij.naam}</strong>
                {rij.afgemeld > 0 && <span className={stijl.onder}>{rij.afgemeld} keer afgemeld</span>}
              </span>
              <span className={stijl.stand}>{externStand(rij)}</span>
            </span>
          </Lijstrij>
        ))}
      </Lijst>
    </Kaart>
  );
}
