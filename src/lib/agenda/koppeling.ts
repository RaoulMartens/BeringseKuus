// De links van de agenda-koppeling (UC-008). Zuivere logica, zonder database.
//
// iPhone: een webcal://-link; de telefoon vraagt of de agenda mag worden toegevoegd. Android: de Google Agenda-app kan geen abonnement
// toevoegen, de website wel: calendar.google.com/calendar/render?cid=webcal://… (niet officieel gedocumenteerd; terugval is de link
// kopiëren en op een computer toevoegen bij "Andere agenda's", "Via URL").

export type Wat = 'alles' | 'diensten';
export type Toestel = 'iphone' | 'android';

/** Het toestel uit de user-agent, voor de volgorde van de kaarten; null op een computer (dan beide kaarten open). */
export function toestelUit(userAgent: string): Toestel | null {
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'iphone';
  if (/Android/.test(userAgent)) return 'android';
  return null;
}

/** Het https-adres van de feed, zonder keuze; `host` komt uit de aanvraag. */
export function feedAdres(host: string, token: string): string {
  return `https://${host}/agenda/${token}.ics`;
}

export function metKeuze(adres: string, wat: Wat): string {
  return wat === 'diensten' ? `${adres}?wat=diensten` : adres;
}

export function iphoneLink(adres: string, wat: Wat): string {
  return metKeuze(adres, wat).replace(/^https:\/\//, 'webcal://');
}

export function androidLink(adres: string, wat: Wat): string {
  return `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(iphoneLink(adres, wat))}`;
}

/** "Voor het laatst bijgewerkt: vandaag 14:05." (of een datum), in Nederlandse tijd. */
export function gekoppeldTekst(opgehaald: Date, nu: Date): string {
  const dag = (moment: Date): string =>
    moment.toLocaleDateString('nl-NL', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'long' });
  const tijd = opgehaald.toLocaleTimeString('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
  });
  const wanneer = dag(opgehaald) === dag(nu) ? 'vandaag' : dag(opgehaald);
  return `Voor het laatst bijgewerkt: ${wanneer} ${tijd}.`;
}
