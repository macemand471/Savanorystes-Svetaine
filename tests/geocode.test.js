import { describe, expect, it } from 'vitest';
import { searchAttempts, splitAddress } from '../src/js/geocode.js';

describe('splitAddress', () => {
  it('nuima buto numerį', () => {
    expect(splitAddress('Aguonu g. 9-29')).toEqual({ street: 'Aguonu g.', house: '9' });
    expect(splitAddress('Didžioji g. 1 butas 4')).toEqual({ street: 'Didžioji g.', house: '1' });
  });

  it('nuima miestą ir pašto kodą', () => {
    expect(splitAddress('Konstitucijos pr. 3, LT-09308 Vilnius')).toEqual({
      street: 'Konstitucijos pr.',
      house: '3',
    });
    expect(splitAddress('Gedimino pr. 9A, Vilnius')).toEqual({
      street: 'Gedimino pr.',
      house: '9A',
    });
  });

  it('palieka gatvę be numerio', () => {
    expect(splitAddress('Žirmūnų g.')).toEqual({ street: 'Žirmūnų g.', house: '' });
  });
});

describe('searchAttempts', () => {
  it('paskutinis bandymas – tik gatvė', () => {
    expect(searchAttempts('savanoriu 39')).toEqual([
      { q: 'savanoriu 39, Vilnius' },
      { street: 'savanoriu 39', city: 'Vilnius' },
      { street: 'savanoriu', city: 'Vilnius' },
    ]);
  });
});
