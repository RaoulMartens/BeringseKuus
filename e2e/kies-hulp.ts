import type { Locator } from '@playwright/test';

/**
 * Kiest iemand in een keuzelijst van een plek. De optie heet "Naam · 2 diensten" (het aantal dit seizoen staat erachter), dus kiezen op de
 * volledige tekst gaat niet; de naam is uniek in de test.
 */
export async function kiesLid(veld: Locator, naam: string): Promise<void> {
  const waarde = await veld.locator('option', { hasText: naam }).first().getAttribute('value');
  if (waarde === null) throw new Error(`${naam} staat niet in de keuzelijst`);
  await veld.selectOption(waarde);
}
