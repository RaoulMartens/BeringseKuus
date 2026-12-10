// De kaart "In je agenda" (ontwerp docs/visueel/programma.html, INDEX punt 67). Op een groot scherm in de zijkolom: titel met kalendericoon, een grijze regel en
// de knop. Op een telefoon is de hele kaart één rij met een pijltje, bovenaan de pagina (de zijkolom staat daar helemaal onderaan).

import Link from 'next/link';

import { Icoon } from '@/components/icoon/icoon';
import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';

import stijl from './agendakaart.module.css';

const UITLEG =
  'Alle activiteiten of alleen je diensten in de agenda van je telefoon, ook als er iets verandert.';

export function AgendakaartZijkolom() {
  return (
    <div className="niet-op-mobiel">
      <Kaart titel="In je agenda" icoon="kalender" ondertitel={UITLEG}>
        <Knop href="/agenda" soort="secundair">
          Zet in je agenda
        </Knop>
      </Kaart>
    </div>
  );
}

export function AgendakaartMobiel() {
  return (
    <Link href="/agenda" className={`alleen-mobiel ${stijl.rij}`}>
      <span className={stijl.inhoud}>
        <span className={stijl.titel}>
          <Icoon naam="kalender" />
          In je agenda
        </span>
        <span className={stijl.uitleg}>{UITLEG}</span>
      </span>
      <Icoon naam="chevron-rechts" className={stijl.pijl} />
    </Link>
  );
}
