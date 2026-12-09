import { describe, expect, it } from 'vitest';
import { areaRedirect } from '../src/js/layout.js';

describe('organizacijos erdvė', () => {
  it('neprisijungusį siunčia prisijungti, kitą rolę – į pradžią', () => {
    expect(areaRedirect(null, '/organizacija', 'organization')).toBe(
      '/prisijungti?next=%2Forganizacija',
    );
    expect(areaRedirect({ role: 'student' }, '/organizacija', 'organization')).toBe('/');
    expect(areaRedirect({ role: 'organization' }, '/organizacija', 'organization')).toBeNull();
  });
});
