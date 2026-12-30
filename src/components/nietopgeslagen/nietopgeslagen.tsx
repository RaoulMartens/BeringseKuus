'use client';

// Weggaan met niet-opgeslagen wijzigingen (UC-004 AF-9, ontwerp admin-wijzigingen-weggooien): wie op een link klikt, de terugknop van
// de browser gebruikt of "Alles ongedaan maken" kiest, krijgt eerst "4 wijzigingen weggooien?" met wat er verloren gaat. Zonder
// wijzigingen gebeurt er niets.
//
// De vraag staat in de plaats van het scherm, maar het formulier blijft eronder bestaan (verborgen): "Verder bewerken" geeft alles terug
// zoals het was. Er gaat niets naar de server. NietOpgeslagen staat om het hele scherm heen; het formulier meldt wat er is gewijzigd
// (`meld`), en Kader zet met WeggooiGrens de vraag op de plek van de inhoud, onder de bovenbalk.
//
// De terugknop: een browser laat een pagina de terugknop niet tegenhouden. Daarom komt er bij de eerste wijziging een tweede stap met
// hetzelfde adres in de geschiedenis; Terug komt dan eerst daar uit, en dat is het moment voor de vraag. Het tabblad sluiten of verversen
// geeft de eigen vraag van de browser (beforeunload), waarvan de tekst niet te kiezen is.

import { useRouter } from 'next/navigation';
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { Icoon } from '@/components/icoon/icoon';
import { Kaart } from '@/components/kaart/kaart';
import { Knop } from '@/components/knop/knop';
import { Kopvlak } from '@/components/kopvlak/kopvlak';
import { wijzigingenTekst } from '@/lib/leden';
import { wegVanPagina, weggooiVraag } from '@/lib/nietopgeslagen';

import stijl from './nietopgeslagen.module.css';

export interface Melding {
  teksten: string[];
  velden?: string[];
  /** De naam op de kaart als die in het formulier zelf staat (een nieuwe activiteit). */
  naam?: string;
  /** Is er iets anders dan bij het openen? Dan is er iets op te slaan (OpslaanKnop). */
  anders?: boolean;
}

/** Waar iemand heen wilde: een link, terug in de browser, of nergens (alles ongedaan maken). */
type Weg = { soort: 'link'; href: string } | { soort: 'terug' } | { soort: 'ongedaan' };

interface Kader {
  stand: Melding;
  vraag: Weg | null;
  onderwerp: string;
  datum?: string;
  uitleg?: string;
  terugTekst: string;
  nieuw: boolean;
  meld: (melding: Melding) => void;
  ongedaan: () => void;
  verder: () => void;
  weggooien: () => void;
}

const Staat = createContext<Kader | null>(null);
const NIETS: Melding = { teksten: [] };

interface Eigenschappen {
  /** De naam op de kaart: de activiteit of het lid. */
  onderwerp: string;
  /** De dag boven de naam, bij een activiteit. */
  datum?: string;
  /** Een zin onder de lijst. */
  uitleg?: string;
  /** "Terug naar de activiteit". */
  terugTekst: string;
  /** Waar Terug heen gaat als er geen vorige pagina is. */
  terugHref: string;
  /** Een activiteit die nog niet bestaat: geen lijst, want alles is nieuw. */
  nieuw?: boolean;
  children: ReactNode;
}

export function NietOpgeslagen({
  onderwerp,
  datum,
  uitleg,
  terugTekst,
  terugHref,
  nieuw = false,
  children,
}: Eigenschappen) {
  const router = useRouter();
  const [stand, zetStand] = useState<Melding>(NIETS);
  const [vraag, zetVraag] = useState<Weg | null>(null);
  // Een nieuwe sleutel zet het scherm opnieuw neer met de waarden waarmee het opende.
  const [ronde, zetRonde] = useState(0);
  const gewijzigd = stand.teksten.length > 0;

  const gewijzigdNu = useRef(false);
  const extraStap = useRef(false);
  /** Bij opslaan of weggooien is weggaan de bedoeling: dan vraagt de browser niets. */
  const magWeg = useRef(false);
  const scroll = useRef(0);
  const focus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    gewijzigdNu.current = gewijzigd;
  }, [gewijzigd]);

  const meld = useCallback((melding: Melding) => {
    magWeg.current = false;
    zetStand((vorige) => (JSON.stringify(vorige) === JSON.stringify(melding) ? vorige : melding));
  }, []);

  const stel = useCallback((weg: Weg) => {
    zetVraag((vorige) => {
      if (vorige === null) {
        scroll.current = window.scrollY;
        focus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      return weg;
    });
  }, []);

  const verder = useCallback(() => zetVraag(null), []);

  // Terug naar het formulier: op de plek waar je was, met de focus op wat je aanklikte.
  const stondVraag = useRef(false);
  useEffect(() => {
    if (vraag) {
      stondVraag.current = true;
      window.scrollTo(0, 0);
    } else if (stondVraag.current) {
      stondVraag.current = false;
      window.scrollTo(0, scroll.current);
      if (focus.current?.isConnected) focus.current.focus({ preventScroll: true });
    }
  }, [vraag]);

  // Klikken op een link. In de vangfase op window, dus vóór de Link van Next de klik ziet.
  useEffect(() => {
    if (!gewijzigd) return;
    const bijKlik = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const href = wegVanPagina(link.href, window.location.href);
      if (href === null) return;
      e.preventDefault();
      e.stopPropagation();
      link.focus({ preventScroll: true });
      stel({ soort: 'link', href });
    };
    const bijSluiten = (e: BeforeUnloadEvent) => {
      if (!magWeg.current) e.preventDefault();
    };
    const bijVersturen = () => {
      magWeg.current = true;
    };
    window.addEventListener('click', bijKlik, true);
    window.addEventListener('beforeunload', bijSluiten);
    window.addEventListener('submit', bijVersturen, true);
    return () => {
      window.removeEventListener('click', bijKlik, true);
      window.removeEventListener('beforeunload', bijSluiten);
      window.removeEventListener('submit', bijVersturen, true);
    };
  }, [gewijzigd, stel]);

  // De terugknop van de browser.
  useEffect(() => {
    if (!gewijzigd || extraStap.current) return;
    window.history.pushState(window.history.state, '', window.location.href);
    extraStap.current = true;
  }, [gewijzigd]);
  useEffect(() => {
    const hier = window.location.pathname;
    const bijTerug = (e: PopStateEvent) => {
      if (!extraStap.current || magWeg.current || window.location.pathname !== hier) return;
      // Dezelfde pagina: de router hoeft niets te doen.
      e.stopImmediatePropagation();
      if (!gewijzigdNu.current) {
        // De wijziging was al met de hand teruggezet: dan is de extra stap niet meer nodig en gaat Terug gewoon door.
        extraStap.current = false;
        window.history.back();
        return;
      }
      window.history.pushState(window.history.state, '', window.location.href);
      stel({ soort: 'terug' });
    };
    window.addEventListener('popstate', bijTerug, true);
    return () => window.removeEventListener('popstate', bijTerug, true);
  }, [stel]);

  // Is er geen vorige pagina (het scherm is rechtstreeks geopend), dan doet Terug niets: na een tel naar de vaste pagina.
  const vangnet = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(vangnet.current), []);

  const weggooien = useCallback(() => {
    if (!vraag) return;
    if (vraag.soort === 'ongedaan') {
      zetStand(NIETS);
      zetRonde((n) => n + 1);
      focus.current = null;
      zetVraag(null);
      return;
    }
    magWeg.current = true;
    if (vraag.soort === 'link') {
      // Vervangt de extra stap, zodat Terug daarna in één keer goed uitkomt.
      router.replace(vraag.href);
      return;
    }
    window.history.go(-2);
    vangnet.current = window.setTimeout(() => router.replace(terugHref), 1000);
  }, [vraag, router, terugHref]);

  const kader = useMemo<Kader>(
    () => ({
      stand,
      vraag,
      onderwerp: stand.naam || onderwerp,
      datum,
      uitleg,
      terugTekst,
      nieuw,
      meld,
      ongedaan: () => stel({ soort: 'ongedaan' }),
      verder,
      weggooien,
    }),
    [stand, vraag, onderwerp, datum, uitleg, terugTekst, nieuw, meld, stel, verder, weggooien],
  );
  return (
    <Staat.Provider value={kader}>
      <Fragment key={ronde}>{children}</Fragment>
    </Staat.Provider>
  );
}

/** Voor het formulier: meld wat er is gewijzigd, en lees welke velden een stip krijgen. Zonder NietOpgeslagen erom doet het niets. */
export function useNietOpgeslagen(): { meld: (melding: Melding) => void; velden: string[] } {
  const kader = useContext(Staat);
  return { meld: kader?.meld ?? nietMelden, velden: kader?.stand.velden ?? GEEN_VELDEN };
}
const nietMelden = () => undefined;
const GEEN_VELDEN: string[] = [];

/** In Kader om de inhoud heen: toont de vraag en verbergt zolang het scherm. Zonder NietOpgeslagen erom verandert er niets. */
export function WeggooiGrens({ children }: { children: ReactNode }) {
  const kader = useContext(Staat);
  if (!kader) return <>{children}</>;
  return (
    <>
      {kader.vraag && <Vraag {...kader} />}
      <div className={kader.vraag ? stijl.verborgen : stijl.door}>{children}</div>
    </>
  );
}

function Vraag({ stand, onderwerp, datum, uitleg, terugTekst, nieuw, verder, weggooien }: Kader) {
  const vak = useRef<HTMLDivElement>(null);
  // Een schermlezer begint bij de vraag, niet bij een link die er niet meer is.
  useEffect(() => vak.current?.focus({ preventScroll: true }), []);
  const titel = weggooiVraag(stand.teksten.length, nieuw);
  return (
    <div ref={vak} tabIndex={-1} role="group" aria-label={titel} className={stijl.vraag}>
      <nav className={stijl.terug} aria-label="Terug">
        <button type="button" onClick={verder}>
          <Icoon naam="pijl-links" />
          {terugTekst}
        </button>
      </nav>
      <Kopvlak titel={titel} />
      <div className={stijl.inhoud}>
        <Kaart>
          {datum && <p className={stijl.datum}>{datum}</p>}
          <h2 className={stijl.naam}>{onderwerp}</h2>
          {nieuw ? (
            <p className={stijl.tekst}>
              Deze activiteit is nog niet opgeslagen. Wat je hebt ingevuld, kun je niet terughalen.
            </p>
          ) : (
            <>
              <h3 className={stijl.label}>Niet opgeslagen</h3>
              <ul className={stijl.lijst}>
                {stand.teksten.map((tekst, i) => (
                  <li key={`${i}-${tekst}`}>{tekst}</li>
                ))}
              </ul>
              {uitleg && <p className={stijl.uitleg}>{uitleg}</p>}
            </>
          )}
        </Kaart>
        <div className={stijl.knoppen}>
          <Knop onClick={verder}>Verder bewerken</Knop>
          <Knop soort="gevaar" onClick={weggooien}>
            Weggooien
          </Knop>
        </div>
      </div>
    </div>
  );
}

/** In het statuspaneel van een activiteit: de vaste uitleg, of zodra er iets is gewijzigd hoeveel ("4 wijzigingen nog niet opgeslagen"). */
export function Wijzigingsstand({ children }: { children: ReactNode }) {
  const aantal = useContext(Staat)?.stand.teksten.length ?? 0;
  return (
    <p aria-live="polite" className={aantal > 0 ? stijl.stand : stijl.standaard}>
      {aantal > 0 ? wijzigingenTekst(aantal) : children}
    </p>
  );
}

/** Opslaan in het statuspaneel van een activiteit: pas te gebruiken als er iets is gewijzigd, net als bij een lid. */
export function OpslaanKnop({ formulier, children }: { formulier: string; children: ReactNode }) {
  const kader = useContext(Staat);
  return (
    <Knop
      type="submit"
      soort="positief"
      icoon="opslaan"
      formulier={formulier}
      naam="actie"
      waarde="opslaan"
      disabled={kader !== null && !kader.stand.anders}
    >
      {children}
    </Knop>
  );
}

/** "Alles ongedaan maken", alleen als er iets te herstellen is. */
export function OngedaanKnop({ soort = 'secundair' }: { soort?: 'secundair' | 'tekst' }) {
  const kader = useContext(Staat);
  if (!kader || kader.stand.teksten.length === 0) return null;
  return (
    <Knop soort={soort} onClick={kader.ongedaan}>
      Alles ongedaan maken
    </Knop>
  );
}
