// De indeling van een scherm zelf, zonder iets op te vragen: de bovenbalk, het kopvlak en de kolommen. Schermkader haalt
// het menu en de gebruiker op en geeft ze hierheen. Dit deel kent geen database en geen cookies, en mag daarom ook in een
// onderdeel dat in de browser draait (de foutpagina, die moet werken als de server of de database niet antwoordt).

import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';

import { Bovenbalk, type MenuOnderdeel } from '@/components/bovenbalk/bovenbalk';
import { Icoon } from '@/components/icoon/icoon';
import { Kopvlak } from '@/components/kopvlak/kopvlak';
import { WeggooiGrens } from '@/components/nietopgeslagen/nietopgeslagen';
import { VERENIGING } from '@/lib/vereniging';

import stijl from './schermkader.module.css';
import { TerugLink } from './terug';

interface Eigenschappen {
  onderdelen?: MenuOnderdeel[];
  /** De knop Beheer naast de naam, voor wie beheerder is of kan worden. */
  beheer?: { href: string; actief: boolean };
  /** De ingelogde persoon in de bovenbalk. */
  gebruiker?: { voornaam: string; href: string };
  titel: string;
  groot?: boolean;
  datum?: string;
  terug?: { href: string; tekst: string };
  zijkolom?: ReactNode;
  children: ReactNode;
}

/** De vaste terug-link van de pagina, zolang de browser het spoor nog niet heeft gelezen. */
function VasteTerug({ terug, klasse }: { terug: { href: string; tekst: string }; klasse?: string }) {
  return (
    <nav className={klasse} aria-label="Terug">
      <Link href={terug.href}>
        <Icoon naam="pijl-links" />
        {terug.tekst}
      </Link>
    </nav>
  );
}

export function Kader({
  onderdelen = [],
  beheer,
  gebruiker,
  titel,
  groot,
  datum,
  terug,
  zijkolom,
  children,
}: Eigenschappen) {
  return (
    <>
      {/* De eerste Tab-stop: het menu overslaan (WCAG 2.4.1). Alleen te zien met de focus erop. */}
      <a href="#inhoud" className={stijl.naarInhoud}>
        Naar de inhoud
      </a>
      <Bovenbalk
        merk={VERENIGING.naam}
        logo={VERENIGING.logo}
        onderdelen={onderdelen}
        beheer={beheer}
        gebruiker={gebruiker}
      />
      <main id="inhoud" tabIndex={-1} className={stijl.main}>
        <WeggooiGrens>
          {/* useSearchParams vraagt om een Suspense-grens; tot de browser het spoor heeft gelezen, staat de vaste link er. */}
          <Suspense fallback={terug ? <VasteTerug terug={terug} klasse={stijl.terug} /> : null}>
            <TerugLink titel={titel} vast={terug} klasse={stijl.terug} />
          </Suspense>
          <Kopvlak titel={titel} datum={datum} groot={groot} />
          <div className={stijl.inhoud}>
            <div className={stijl.hoofd}>{children}</div>
            {zijkolom && <div className={stijl.zij}>{zijkolom}</div>}
          </div>
        </WeggooiGrens>
      </main>
    </>
  );
}
