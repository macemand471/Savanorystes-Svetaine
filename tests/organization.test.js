import { describe, expect, it } from 'vitest';
import { areaRedirect, areaSwitchHref } from '../src/js/layout.js';

describe('organizacijos erdvė', () => {
  it('neprisijungusį siunčia prisijungti, kitą rolę – į pradžią', () => {
    expect(areaRedirect(null, '/organizacija', 'organization')).toBe(
      '/prisijungti?next=%2Forganizacija',
    );
    expect(areaRedirect({ role: 'student' }, '/organizacija', 'organization')).toBe('/');
    expect(areaRedirect({ role: 'organization' }, '/organizacija', 'organization')).toBeNull();
  });
});

describe('valdymo skydelio nuoroda viršuje', () => {
  it('viešame puslapyje veda į savo erdvę, erdvėje nerodoma', () => {
    const org = { role: 'organization' };
    expect(areaSwitchHref(org, false)).toBe('/organizacija');
    expect(areaSwitchHref(org, true)).toBeNull();
  });

  it('nerodoma neprisijungusiam, be erdvės ir mokinio erdvėje', () => {
    expect(areaSwitchHref(null, false)).toBeNull();
    expect(areaSwitchHref({ role: 'student' }, true)).toBeNull();
  });
});
