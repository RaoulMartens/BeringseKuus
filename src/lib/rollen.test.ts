import { describe, expect, it } from 'vitest';

import { rolBij } from './rollen';

describe('rolBij', () => {
  it('noemt een persoon met "als"', () => {
    expect(rolBij('drankhaler')).toBe('als drankhaler');
    expect(rolBij('bob')).toBe('als BOB');
  });

  it('noemt een taak of plek zonder "als"', () => {
    expect(rolBij('oud_papier_ophalen')).toBe('voor oud papier ophalen');
    expect(rolBij('buffet')).toBe('bij het buffet');
    expect(rolBij('Garderobe')).toBe('voor garderobe');
  });

  it('zet meer rollen in één zin', () => {
    expect(rolBij('eindverantwoordelijke', 'bob')).toBe('als eindverantwoordelijke en BOB');
    expect(rolBij('buffet', 'tapper')).toBe('als tapper en bij het buffet');
  });
});
