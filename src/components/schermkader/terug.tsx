'use client';

// De terug-link bovenaan een scherm (ontwerp `.wf-nav`). Op de server staat de vaste link van de pagina; in de browser wordt het de
// pagina waar je vandaan kwam, als dat een overzicht of een activiteit of lid is (src/lib/terugspoor.ts). Elk scherm met een kader
// schrijft zich in het spoor, ook een scherm zonder terug-link (het beheeroverzicht), zodat de volgende pagina weet waar je was.

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

import { Icoon } from '@/components/icoon/icoon';
import { kiesTerug, leesSpoor, werkSpoorBij, type Terug } from '@/lib/terugspoor';

const SLEUTEL = 'bk-terugspoor';

function leesRuw(): string | null {
  try {
    return window.sessionStorage.getItem(SLEUTEL);
  } catch {
    // Geen sessionStorage (privévenster met blokkade): dan blijft de vaste link staan.
    return null;
  }
}

// Het spoor verandert alleen door dit onderdeel zelf (bij elk scherm opnieuw gelezen); een ander tabblad heeft een eigen spoor.
const geenAbonnement = () => () => undefined;

export function TerugLink({ titel, vast, klasse }: { titel: string; vast?: Terug; klasse?: string }) {
  // Pad en zoekdeel: een ander filter (Wijzigingen ?soort=) is dezelfde pagina, maar Terug moet het filter onthouden.
  const pad = usePathname();
  const zoek = useSearchParams().toString();
  const ruw = useSyncExternalStore(geenAbonnement, leesRuw, () => null);
  const nu = { url: zoek ? `${pad}?${zoek}` : pad, pad, titel };

  // Het spoor bijwerken is een schrijfactie: na het tekenen. Het tekenen zelf rekent met hetzelfde spoor alsof het al is bijgewerkt.
  useEffect(() => {
    try {
      const spoor = werkSpoorBij(leesSpoor(leesRuw()), { url: nu.url, pad: nu.pad, titel: nu.titel });
      window.sessionStorage.setItem(SLEUTEL, JSON.stringify(spoor));
    } catch {
      // Zie leesRuw.
    }
  }, [nu.url, nu.pad, nu.titel]);

  if (!vast) return null;
  const keuze = ruw === null ? vast : kiesTerug(werkSpoorBij(leesSpoor(ruw), nu), vast);
  return (
    <nav className={klasse} aria-label="Terug">
      <Link href={keuze.href}>
        <Icoon naam="pijl-links" />
        {keuze.tekst}
      </Link>
    </nav>
  );
}
