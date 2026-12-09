import { describe, expect, it } from 'vitest';
import { areaRedirect, areaSwitchLink } from '../src/js/layout.js';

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
  it('viešame puslapyje veda į savo erdvę, erdvėje – į svetainę', () => {
    const org = { role: 'organization' };
    expect(areaSwitchLink(org, false)).toEqual({ href: '/organizacija', key: 'nav.controlPanel' });
    expect(areaSwitchLink(org, true)).toEqual({ href: '/', key: 'nav.toSite' });
  });

  it('nerodoma neprisijungusiam, be erdvės ir mokinio erdvėje', () => {
    expect(areaSwitchLink(null, false)).toBeNull();
    expect(areaSwitchLink({ role: 'school' }, false)).toBeNull();
    expect(areaSwitchLink({ role: 'student' }, true, true)).toBeNull();
  });
});
