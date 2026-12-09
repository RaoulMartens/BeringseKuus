'use client';

// De keuze en de toestelkaarten van de agenda-koppeling (UC-008, ontwerp docs/visueel agenda en agenda-gekoppeld). Na een tik gaat het
// scherm naar wat het dan weet: "Bevestig op je telefoon" of "Link gekopieerd"; gekoppeld is het pas als de agenda-app de feed heeft
// opgehaald (dat toont de pagina zelf).

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { Icoon } from '@/components/icoon/icoon';
import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Melding } from '@/components/melding/melding';
import { androidLink, iphoneLink, metKeuze, type Toestel, type Wat } from '@/lib/agenda/koppeling';

import stijl from './agenda.module.css';

interface Eigenschappen {
  adres: string;
  aantal: Record<Wat, number>;
  /** Het toestel uit de user-agent: die kaart staat bovenaan en open, de andere dicht. Onbekend (een computer): beide open. */
  toestel: Toestel | null;
  /** Wat de agenda-app nu ophaalt; leeg als hij nog niet is gekoppeld. */
  huidig: Wat | null;
}

function komende(aantal: number, wat: Wat): string {
  if (aantal === 0) return wat === 'diensten' ? 'nog geen diensten' : 'nog niets gepland';
  return `${aantal} komende`;
}

export function Koppelknoppen({ adres, aantal, toestel, huidig }: Eigenschappen) {
  const router = useRouter();
  const [wat, setWat] = useState<Wat>(huidig ?? 'alles');
  const [nietGekopieerd, setNietGekopieerd] = useState(false);
  const link = metKeuze(adres, wat);
  const gekoppeld = huidig !== null;

  async function kopieer(): Promise<void> {
    try {
      await navigator.clipboard.writeText(link);
      router.push('/agenda?stap=gekopieerd');
    } catch {
      setNietGekopieerd(true);
    }
  }

  // De webcal-link opent de agenda-app; daarna toont het scherm de volgende stap.
  function naTik(): void {
    window.setTimeout(() => router.push('/agenda?stap=bevestigen'), 300);
  }

  const iphone = (
    <Platformkaart key="iphone" titel="iPhone" open={toestel !== 'android'}>
      <p className={stijl.uitleg}>Eén tik, daarna staat alles erin.</p>
      <a className={stijl.knop} href={iphoneLink(adres, wat)} onClick={naTik}>
        Zet in je agenda
      </a>
    </Platformkaart>
  );

  const android = (
    <Platformkaart key="android" titel="Android" open={toestel !== 'iphone'}>
      <p className={stijl.uitleg}>Google Agenda vraagt of je de agenda wilt toevoegen.</p>
      <a
        className={stijl.knop}
        href={androidLink(adres, wat)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={naTik}
      >
        Zet in je agenda
      </a>
      <div className={stijl.tweedeKeus}>
        <p className={stijl.klein}>Lukt het niet? Voeg hem zelf toe:</p>
        <ol className={stijl.stappen}>
          <li>Kopieer de link.</li>
          <li>Open Google Agenda op een computer.</li>
          <li>Kies &ldquo;Andere agenda&rsquo;s&rdquo;, dan &ldquo;Via URL&rdquo;, en plak de link.</li>
        </ol>
        <div className={stijl.kopieerrij}>
          <div className={stijl.linkveld}>
            <Icoon naam="link" />
            <code className={stijl.linktekst}>{link}</code>
          </div>
          <Knop soort="secundair" icoon="kopie" onClick={() => void kopieer()}>
            Link kopiëren
          </Knop>
        </div>
        {nietGekopieerd && (
          <Melding soort="let-op">
            Kopiëren lukte niet. Selecteer de link hierboven en kopieer hem zelf.
          </Melding>
        )}
      </div>
    </Platformkaart>
  );

  const kaarten = toestel === 'android' ? [android, iphone] : [iphone, android];
  const opnieuw = gekoppeld && wat !== huidig;

  return (
    <>
      <Kaart titel={gekoppeld ? 'Wat staat erin?' : 'Wat wil je in je agenda?'}>
        <div className={stijl.tegels} role="radiogroup" aria-label="Wat komt in je agenda">
          {(['alles', 'diensten'] as const).map((optie) => (
            <label key={optie} className={stijl.tegel}>
              <input
                type="radio"
                name="wat"
                className={stijl.radio}
                checked={wat === optie}
                onChange={() => setWat(optie)}
              />
              <span className={stijl.tegeltekst}>
                <b>{optie === 'alles' ? 'Alle activiteiten' : 'Mijn diensten'}</b>
                {komende(aantal[optie], optie)}
              </span>
            </label>
          ))}
        </div>
        {opnieuw && (
          <div className={stijl.opnieuw}>
            <Melding soort="info">Koppel je agenda hieronder opnieuw om dit te veranderen.</Melding>
          </div>
        )}
      </Kaart>
      {(!gekoppeld || opnieuw) && (
        <>
          {kaarten}
          <p className={stijl.klein}>Deze link is alleen voor jou. Deel hem niet.</p>
        </>
      )}
    </>
  );
}

function Platformkaart({ titel, open, children }: { titel: string; open: boolean; children: ReactNode }) {
  return (
    <details className={stijl.platform} open={open}>
      <summary className={stijl.platformKop}>
        <h2 className={stijl.titel}>{titel}</h2>
        <Icoon naam="chevron-omlaag" />
      </summary>
      <div className={stijl.platformInhoud}>{children}</div>
    </details>
  );
}
