import { describe, expect, it } from 'vitest';

import { activiteitTitel, leesTabtitel, tabtitel } from './tabtitel';

describe('tabtitel', () => {
  it('zet het scherm voor de naam van het platform', () => {
    expect(tabtitel('Start')).toBe('Start – Ledenplatform');
  });

  it('noemt een activiteit met de dag, zonder weekdag', () => {
    expect(activiteitTitel({ naam: 'Bonte Avond', datum: '2027-01-15' })).toBe('Bonte Avond, 15 januari');
  });

  it('gebruikt wat er is gelezen', async () => {
    expect(await leesTabtitel('Lid', () => Promise.resolve('Truus Janssen'))).toEqual({
      title: 'Truus Janssen – Ledenplatform',
    });
  });

  it('valt terug op de algemene titel als er niets is of het lezen mislukt', async () => {
    expect(await leesTabtitel('Lid', () => Promise.resolve(null))).toEqual({ title: 'Lid – Ledenplatform' });
    expect(await leesTabtitel('Lid', () => Promise.reject(new Error('storing')))).toEqual({
      title: 'Lid – Ledenplatform',
    });
  });
});
