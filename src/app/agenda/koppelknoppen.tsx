'use client';

// De keuze en de knoppen van de agenda-koppeling (UC-008). Na een tik zegt het scherm alleen wat het weet: "bevestig op je telefoon" of
// "link gekopieerd"; gekoppeld is het pas als de agenda-app de feed heeft opgehaald (dat toont de pagina zelf).

import { useState } from 'react';

import { Knop } from '@/components/knop/knop';
import { Melding } from '@/components/melding/melding';
import { androidLink, iphoneLink, metKeuze, type Wat } from '@/lib/agenda/koppeling';

import stijl from './agenda.module.css';

type Na = null | 'bevestigen' | 'gekopieerd' | 'niet-gekopieerd';

export function Koppelknoppen({ adres }: { adres: string }) {
  const [wat, setWat] = useState<Wat>('alles');
  const [na, setNa] = useState<Na>(null);
  const link = metKeuze(adres, wat);

  async function kopieer(): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      setNa('gekopieerd');
    } catch {
      setNa('niet-gekopieerd');
    }
  }

  return (
    <div className={stijl.knoppen}>
      <fieldset className={stijl.keuze}>
        <legend className={stijl.verborgen}>Wat wil je in je agenda?</legend>
        <label className={stijl.optie}>
          <input type="radio" name="wat" checked={wat === 'alles'} onChange={() => setWat('alles')} />
          Alle activiteiten
        </label>
        <label className={stijl.optie}>
          <input type="radio" name="wat" checked={wat === 'diensten'} onChange={() => setWat('diensten')} />
          Alleen mijn diensten
        </label>
      </fieldset>

      <div className={stijl.telefoon}>
        <h3 className={stijl.kopje}>iPhone</h3>
        <p className={stijl.uitleg}>Eén tik, daarna staat alles erin.</p>
        <a className={stijl.knop} href={iphoneLink(adres, wat)} onClick={() => setNa('bevestigen')}>
          Zet in je agenda
        </a>
      </div>
      <div className={stijl.telefoon}>
        <h3 className={stijl.kopje}>Android</h3>
        <p className={stijl.uitleg}>Google Agenda vraagt of je de agenda wilt toevoegen.</p>
        <a
          className={stijl.knop}
          href={androidLink(adres, wat)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setNa('bevestigen')}
        >
          Zet in je agenda
        </a>
      </div>

      {na === 'bevestigen' && (
        <Melding soort="info">
          Bevestig het op je telefoon. Daarna staan de activiteiten in je agenda.
        </Melding>
      )}

      <div className={stijl.link}>
        <p className={stijl.uitleg}>
          Lukt het niet? Kopieer de link en voeg hem op een computer toe in Google Agenda, via &ldquo;Andere
          agenda&rsquo;s&rdquo; en &ldquo;Via URL&rdquo;.
        </p>
        <code className={stijl.adres}>{link}</code>
        <Knop type="button" soort="secundair" onClick={() => void kopieer()}>
          Link kopiëren
        </Knop>
        {na === 'gekopieerd' && (
          <Melding soort="succes">
            Link gekopieerd. Plak hem nu in Google Agenda op een computer. Zodra die hem ophaalt, zie je hier
            dat je agenda is gekoppeld.
          </Melding>
        )}
        {na === 'niet-gekopieerd' && (
          <Melding soort="let-op">
            Kopiëren lukte niet. Selecteer de link hierboven en kopieer hem zelf.
          </Melding>
        )}
        <p className={stijl.klein}>Deze link is alleen voor jou. Deel hem niet.</p>
      </div>
    </div>
  );
}
