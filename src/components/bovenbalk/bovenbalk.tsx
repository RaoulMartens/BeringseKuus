// De bovenbalk (docs/visueel/stijl.css, sectie 4): de naam van de vereniging, de onderdelen van het menu en wie is
// ingelogd. Een echte <header> met een <nav> (landmarks, bouwgids 14.3). Elk onderdeel heeft een stip in een eigen kleur
// uit het thema; de stip is versiering, de tekst draagt de betekenis. Het onderdeel waar je bent staat in `aria-current`.
//
// Beheer is geen onderdeel van het menu maar een knop naast je naam (24-11-2026), voor wie beheerder is of kan worden. Naam en
// rondje zijn samen één link naar Mijn account.
//
// Op een telefoon (smaller dan 700 px) vervalt de naam van de vereniging en van de gebruiker (ontwerpbesluit): het menu en het rondje blijven.
// Voor een beheerder krijgt de balk een tweede rij (7-12-2026, bestuur): bovenaan het logo en het rondje, eronder het menu met Beheer als
// pil aan het einde. Zo staan alle vier de ingangen op één tik, met hun eigen naam; leden houden de balk met één rij.

import Image from 'next/image';
import Link from 'next/link';

import stijl from './bovenbalk.module.css';

export interface MenuOnderdeel {
  href: string;
  label: string;
  /** Welke themakleur de stip krijgt: 1, 2 of 3 (thema-stip-1 t/m 3). */
  stip: 1 | 2 | 3;
  /** Hier ben je nu. */
  actief?: boolean;
}

interface Eigenschappen {
  /** De naam van de vereniging, uit het thema. */
  merk: string;
  /** Het logo van de vereniging: versiering naast de naam (alt-tekst leeg). Breedte en hoogte zijn die van het bestand, voor de verhouding. */
  logo?: { src: string; breedte: number; hoogte: number };
  onderdelen: MenuOnderdeel[];
  /** De knop Beheer naast de naam; leeg voor wie geen beheerder is. */
  beheer?: { href: string; actief: boolean };
  /** De ingelogde persoon: de voornaam en waar het rondje naartoe leidt. */
  gebruiker?: { voornaam: string; href: string };
}

const STIP: Record<1 | 2 | 3, string | undefined> = { 1: stijl.stip1, 2: stijl.stip2, 3: stijl.stip3 };

export function Bovenbalk({ merk, logo, onderdelen, beheer, gebruiker }: Eigenschappen) {
  return (
    <header className={[stijl.balk, beheer ? stijl.metBeheer : undefined].filter(Boolean).join(' ')}>
      <div className={stijl.merk}>
        {logo && (
          // een svg: niets te optimaliseren (next/image zou hem anders door de beeldverwerking halen)
          <Image
            className={stijl.logo}
            src={logo.src}
            alt=""
            width={logo.breedte}
            height={logo.hoogte}
            unoptimized
            priority
          />
        )}
        <span className={stijl.naam}>{merk}</span>
      </div>
      {onderdelen.length > 0 && (
        <nav aria-label="Hoofdmenu" className={stijl.navigatie}>
          <ul className={stijl.menu}>
            {onderdelen.map((onderdeel) => (
              <li key={onderdeel.href}>
                <Link
                  href={onderdeel.href}
                  className={[
                    stijl.onderdeel,
                    STIP[onderdeel.stip],
                    onderdeel.actief ? stijl.actief : undefined,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-current={onderdeel.actief ? 'page' : undefined}
                >
                  {onderdeel.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <div className={stijl.ruimte} />
      {beheer && (
        <Link
          href={beheer.href}
          className={[stijl.beheer, beheer.actief ? stijl.beheerActief : undefined].filter(Boolean).join(' ')}
          aria-current={beheer.actief ? 'page' : undefined}
        >
          Beheer
        </Link>
      )}
      {gebruiker && (
        <Link href={gebruiker.href} className={stijl.account}>
          {/* De naam van de link komt uit zijn tekst ("Mijn account (Sam)"), niet uit een aria-label: met een label naast de zichtbare
              naam vindt axe de zichtbare tekst niet in de naam (label-content-name-mismatch, WCAG 2.5.3). Op een telefoon is de naam
              alleen visueel weg, zodat hij in de naam blijft. */}
          <span className={stijl.verborgen}>Mijn account (</span>
          <span className={stijl.gebruikersnaam}>{gebruiker.voornaam}</span>
          <span className={stijl.verborgen}>)</span>
          <span className={stijl.rondje} aria-hidden="true">
            {gebruiker.voornaam.slice(0, 1).toUpperCase()}
          </span>
        </Link>
      )}
    </header>
  );
}
