// Een kaart: een wit vlak met een titel (docs/visueel/stijl.css, sectie 5 en 9). Alle kaarttitels staan in dezelfde
// themakleur. Een kaart die uit rijen bestaat (`lijst`) heeft geen opvulling rond de rijen: ze lopen van rand tot rand,
// zoals in GitHub, Stripe en Linear (hover, markering en scheidingslijn zonder wit randje). De rijen zelf komen uit
// Lijst en Lijstrij.

import type { ReactNode } from 'react';

import { Icoon, type IcoonNaam } from '@/components/icoon/icoon';

import stijl from './kaart.module.css';

interface Eigenschappen {
  titel?: ReactNode;
  /** Een icoon voor de titel, in de kleur van de titel (alleen de kaart In je agenda, docs/visueel/INDEX.md punt 67). */
  icoon?: IcoonNaam;
  /** Het kopniveau in de pagina; kies het niveau dat bij de plek in de koppenstructuur hoort. */
  kop?: 'h2' | 'h3';
  /** Een zachte regel onder de titel. */
  ondertitel?: string;
  /** Iets dat rechts van de titel staat, bijvoorbeeld een schakelaar. */
  actie?: ReactNode;
  /** De kaart bestaat uit een Lijst: de rijen lopen over de volle breedte. */
  lijst?: boolean;
  /**
   * De titel als klein grijs label in plaats van de grote titel in themakleur (`.wf-label` in het ontwerp). Per scherm valt één
   * ding op: de kaart waar de actie zit houdt de grote titel, de overige kaarten zijn labels.
   */
  label?: boolean;
  /** Er staat (nu) niets onder de kop, bijvoorbeeld een kaart met een schakelaar die uit staat: dan geen lege ruimte onderaan. */
  leeg?: boolean;
  children: ReactNode;
}

export function Kaart({
  titel,
  icoon,
  kop: Kop = 'h2',
  ondertitel,
  actie,
  lijst,
  label,
  leeg,
  children,
}: Eigenschappen) {
  const titelKlasse = [label ? stijl.label : stijl.titel, icoon ? stijl.metIcoon : undefined]
    .filter(Boolean)
    .join(' ');
  const titelInhoud = icoon ? (
    <>
      <Icoon naam={icoon} />
      {titel}
    </>
  ) : (
    titel
  );
  const kop = titel ? (
    <div
      className={[
        lijst ? stijl.lijstKop : stijl.kop,
        label ? stijl.labelKop : undefined,
        leeg ? stijl.kopLeeg : undefined,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {actie ? (
        <div className={stijl.titelrij}>
          <Kop className={titelKlasse}>{titelInhoud}</Kop>
          {actie}
        </div>
      ) : (
        <Kop className={titelKlasse}>{titelInhoud}</Kop>
      )}
      {ondertitel && <p className={stijl.ondertitel}>{ondertitel}</p>}
    </div>
  ) : null;

  return (
    <section className={[stijl.kaart, lijst ? stijl.lijstkaart : undefined].filter(Boolean).join(' ')}>
      {kop}
      {children}
    </section>
  );
}
