// De kaart "Bestuur: externe bijeenkomsten" op het beheeroverzicht. Het raster "Wie is aan de beurt?" is opgegaan in "Diensten en afmeldingen"
// (/beheer/verdeling, 10-12-2026).

import { externTekst, type ExternRij } from '@/lib/verdeling';

import stijl from './verdelingsraster.module.css';

interface ExternEigenschappen {
  rijen: ExternRij[];
}

/**
 * Hoeveel externe bijeenkomsten elk bestuurslid dit seizoen heeft bijgewoond (bestuur, 7-12-2026: minimaal 3). Alleen woorden en een
 * getal, geen blokkade; wie het minimum haalt krijgt een vinkje in woorden ("Klaar").
 */
export function ExterneBijeenkomstenKaart({ rijen }: ExternEigenschappen) {
  return (
    <section className={stijl.kaart} aria-label="Externe bijeenkomsten van het bestuur">
      <h2 className={stijl.label}>Bestuur: externe bijeenkomsten</h2>
      <ul className={stijl.externLijst}>
        {rijen.map((rij) => (
          <li key={rij.lidId} className={stijl.externRij}>
            <span>{rij.naam}</span>
            <span className={rij.klaar ? stijl.externKlaar : stijl.externNog}>
              {rij.klaar ? 'Klaar · ' : ''}
              {externTekst(rij)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
