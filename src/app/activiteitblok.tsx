// Een activiteit zoals een lid hem leest (UC-001): het kaartje met de tijdlijn, "belangrijk om te weten" en de rolbezetting.
// Het welkomscherm toont dit voor de eerstvolgende activiteit(en), het activiteitscherm in het programma voor één. De
// zijkolom "Jouw status" staat er los van, want die hoort bij alle activiteiten van het scherm samen.

import { Icoon } from '@/components/icoon/icoon';
import { Rolbezetting } from '@/components/rolbezetting/rolbezetting';
import type { StatusRegel } from '@/components/jouwstatus/jouwstatus';
import { Tijdlijnkaartje } from '@/components/tijdlijnkaartje/tijdlijnkaartje';
import { afmeldenHref, maakAanbod } from '@/lib/afmelden';
import { groepeerBak } from '@/lib/bak';
import type { Gebruiker } from '@/lib/gebruiker';
import { ruilHref } from '@/lib/ruilen';
import {
  groepeerRollen,
  isNogNietIngedeeld,
  maakJouwstatus,
  maakTijdlijn,
  statusZin,
  type LedenActiviteit,
} from '@/lib/ledenactiviteit';

import { trekAfmeldingIn } from './afmelden/acties';
import type { Indeling } from './ledenactiviteit';

import type { ReactNode } from 'react';

import stijl from './activiteitblok.module.css';

interface Eigenschappen {
  activiteit: LedenActiviteit;
  indeling: Indeling;
  eigenLidId: string;
  /** De regel boven de naam ("Morgen, vrijdag 22 januari"); leeg als de kop van de pagina de dag al noemt. */
  dag?: string;
  /** Toon de naam als kop in het kaartje; niet als de naam al de <h1> van de pagina is. */
  metNaam: boolean;
  /** Iets dat direct onder het kaartje komt, voor de rest van het blok: op een telefoon de status (ontwerp 16-10-2026). */
  naKaartje?: ReactNode;
  /** Waar "Neem over" achter de naam van een ander naartoe gaat. */
  overnemen?: (lidId: string) => string;
  /** Het bestuur neemt elke rol over; een gewoon lid alleen een ruilbare rol. */
  overnemenAlleRollen?: boolean;
}

export function Activiteitblok({
  activiteit,
  indeling,
  eigenLidId,
  dag,
  metNaam,
  naKaartje,
  overnemen,
  overnemenAlleRollen,
}: Eigenschappen) {
  const groepen = groepeerRollen(indeling.plekken, eigenLidId);
  const notitie = activiteit.notitie?.trim();
  // De bak (BA-8): onder de rolbezetting, alleen lezen, alleen kopjes waar iemand zit.
  const bak = groepeerBak(indeling.bak, eigenLidId).map((groep) => ({
    rol: groep.titel,
    label: groep.titel,
    namen: groep.namen,
  }));

  return (
    <>
      <Tijdlijnkaartje
        dag={dag}
        naam={metNaam ? activiteit.naam : undefined}
        kop={metNaam ? 'h2' : undefined}
        stops={maakTijdlijn(activiteit)}
      />
      {naKaartje}
      {notitie && (
        <section className={stijl.belangrijk}>
          <h2 className={stijl.belangrijkKop}>
            <Icoon naam="info" className={stijl.belangrijkIcoon} />
            Belangrijk om te weten
          </h2>
          <p className={stijl.belangrijkTekst}>{notitie}</p>
        </section>
      )}
      <Rolbezetting
        activiteit={activiteit.naam}
        groepen={groepen}
        telefoon={indeling.telefoon}
        overnemen={overnemen}
        overnemenAlleRollen={overnemenAlleRollen}
        onderaan={isNogNietIngedeeld(groepen) ? 'De rest van de indeling volgt nog.' : undefined}
      />
      {bak.length > 0 && (
        <Rolbezetting activiteit={activiteit.naam} groepen={bak} telefoon={null} titel="Bak" zonderIcoon />
      )}
    </>
  );
}

/** De regel in het paneel "Jouw status" voor een activiteit. */
export function maakStatusRegel(
  activiteit: LedenActiviteit,
  indeling: Indeling,
  gebruiker: Pick<Gebruiker, 'lidId' | 'isBeheerder' | 'alleenBeheer'>,
  nu: Date,
): StatusRegel {
  const eigenLidId = gebruiker.lidId;
  const groepen = groepeerRollen(indeling.plekken, eigenLidId);
  const status = maakJouwstatus(
    activiteit.naam,
    groepen,
    indeling.afgemeld,
    indeling.bak.some((plek) => plek.lidId === eigenLidId),
  );
  const geweest = new Date(activiteit.eindigtOm).getTime() <= nu.getTime();
  const beheerHref = gebruiker.isBeheerder ? { beheerHref: `/beheer/activiteiten/${activiteit.id}` } : {};
  // Een beheeraccount telt niet mee als lid: het staat dus niet op aanwezig en heeft niets af te melden. Staat er toch een plek of een
  // afmelding op, dan blijft die gewoon zichtbaar.
  if (gebruiker.alleenBeheer && status.rollen.length === 0 && !status.afgemeld) {
    return {
      id: activiteit.id,
      naam: activiteit.naam,
      soort: 'beheerder',
      tekst: 'Je kijkt mee als beheerder.',
      ...beheerHref,
    };
  }
  const zin = statusZin(status, geweest);
  // Welke knoppen er staan: afmelden zonder dienst, intrekken als je bent afgemeld, en een uitleg bij een beheerrol of dienst.
  const ev = indeling.plekken.find((plek) => plek.rol === 'eindverantwoordelijke');
  const aanbod = maakAanbod(
    activiteit,
    nu,
    indeling.afgemeld,
    status.rollen,
    ev ? { naam: ev.naam, telefoon: indeling.telefoon } : null,
  );
  return {
    id: activiteit.id,
    naam: activiteit.naam,
    soort: zin.soort,
    tekst: zin.tekst,
    ...(geweest ? { geweest } : {}),
    ...beheerHref,
    ...(aanbod.afmelden ? { afmeldHref: afmeldenHref(activiteit.id) } : {}),
    ...(aanbod.overdragen ? { overdragenHref: ruilHref(activiteit.id) } : {}),
    ...(aanbod.intrekken ? { intrekActie: trekAfmeldingIn } : {}),
    ...(aanbod.hulp ? { hulp: aanbod.hulp } : {}),
  };
}
