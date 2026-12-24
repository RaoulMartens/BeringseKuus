'use client';

import { useState } from 'react';

import { Knop } from '@/components/knop/knop';

import stijl from './formulier.module.css';

const MELDING = {
  gelukt: 'Gekopieerd. Plak de code in je app.',
  mislukt: 'Kopiëren lukt hier niet. Houd je vinger op de code en kies Kopieer.',
};

/** Kopieert de sleutel: op de telefoon waar de app op staat, kun je de QR-code niet scannen. */
export function Kopieerknop({ tekst }: { tekst: string }) {
  const [uitkomst, setUitkomst] = useState<keyof typeof MELDING | null>(null);

  async function kopieer(): Promise<void> {
    try {
      await navigator.clipboard.writeText(tekst);
      setUitkomst('gelukt');
    } catch {
      setUitkomst('mislukt');
    }
  }

  return (
    <div className={stijl.kopieer}>
      <Knop soort="secundair" icoon="kopie" onClick={() => void kopieer()}>
        Code kopiëren
      </Knop>
      <span role="status">{uitkomst && MELDING[uitkomst]}</span>
    </div>
  );
}
