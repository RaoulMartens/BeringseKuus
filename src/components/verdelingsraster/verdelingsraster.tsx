// Het raster van "Wie is aan de beurt?" (UC-012), een kaart op het beheeroverzicht, zonder uitleg: hetzelfde bolletje met initialen als "Wie komt er?", met het aantal diensten als klein
// getal erop. Gestippeld = nog geen dienst, licht = één of twee, donker = drie of meer; de trap staat naast het getal, zodat kleur niet
// het enige signaal is. De naam met het aantal staat bij hover en focus (data-naam) en voor een schermlezer (aria-label); het bolletje is
// focusbaar zodat het ook met het toetsenbord en door te tikken werkt.

import {
  apartTekst,
  dienstenTekst,
  externTekst,
  trapVan,
  type ExternRij,
  type Verdeling,
} from '@/lib/verdeling';

import stijl from './verdelingsraster.module.css';

interface Eigenschappen {
  verdeling: Verdeling;
}

const KLASSE = { geen: stijl.geen, weinig: undefined, veel: stijl.veel } as const;

export function Verdelingsraster({ verdeling }: Eigenschappen) {
  return (
    <section className={stijl.kaart} aria-label="Alle leden en hun diensten dit seizoen">
      <h2 className={stijl.label}>Wie is aan de beurt?</h2>
      <ul className={stijl.leden}>
        {verdeling.rijen.map((rij) => (
          <li
            key={rij.lidId}
            className={[stijl.lid, KLASSE[trapVan(rij.aantal)]].filter(Boolean).join(' ')}
            tabIndex={0}
            data-naam={[
              `${rij.naam} · ${rij.aantal} ${rij.aantal === 1 ? 'dienst' : 'diensten'} dit seizoen`,
              apartTekst(rij),
            ]
              .filter(Boolean)
              .join(' · ')}
            aria-label={[`${rij.naam}, ${dienstenTekst(rij.aantal)}`, apartTekst(rij)]
              .filter(Boolean)
              .join(', ')}
          >
            {rij.initialen}
            {rij.aantal > 0 && (
              <span className={stijl.teller} aria-hidden="true">
                {rij.aantal}
              </span>
            )}
          </li>
        ))}
      </ul>
      <div className={stijl.legenda} aria-hidden="true">
        <span>
          <span className={`${stijl.lid} ${stijl.geen} ${stijl.klein}`} />
          nog geen dienst
        </span>
        <span>
          <span className={`${stijl.lid} ${stijl.klein}`} />1 of 2
        </span>
        <span>
          <span className={`${stijl.lid} ${stijl.veel} ${stijl.klein}`} />3 of meer
        </span>
      </div>
    </section>
  );
}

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
