// Een zin met een telefoonnummer erin: het nummer wordt een link om te bellen. De zin zelf komt uit de logica (maakAanbod in
// src/lib/afmelden.ts), die geen opmaak kent.

import { Fragment } from 'react';

/** Een telefoonnummer: tien of meer cijfers, met spaties of een streepje ertussen en eventueel een plus ervoor. */
const NUMMER = /(\+?\d(?:[ -]?\d){9,})/;

export function Beltekst({ children }: { children: string }) {
  // split met een groep geeft de tekst op de even plekken en de nummers op de oneven plekken
  return children.split(NUMMER).map((deel, i) =>
    i % 2 === 1 ? (
      <a key={i} href={`tel:${deel.replace(/[^\d+]/g, '')}`}>
        {deel}
      </a>
    ) : (
      <Fragment key={i}>{deel}</Fragment>
    ),
  );
}
