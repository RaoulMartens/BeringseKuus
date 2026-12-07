import type { Page } from '@playwright/test';

/**
 * Naar Beheer, zoals een beheerder dat doet: met de knop Beheer in de bovenbalk. Op een telefoon (smaller dan 700 px) staat die op een tweede rij
 * onder het logo, naast het menu (7-12-2026).
 */
export async function gaNaarBeheer(page: Page): Promise<void> {
  await page.getByRole('banner').getByRole('link', { name: 'Beheer' }).click();
}
