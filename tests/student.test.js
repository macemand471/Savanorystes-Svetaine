import { describe, expect, it } from 'vitest';
import { homeFor } from '../src/js/auth.js';
import { studentAreaRedirect } from '../src/js/layout.js';

describe('mokinio erdvė', () => {
  it('neprisijungusį siunčia prisijungti ir po to grąžina atgal', () => {
    expect(studentAreaRedirect(null, '/mokinys/veiklos?district=antakalnis')).toBe(
      '/prisijungti?next=%2Fmokinys%2Fveiklos%3Fdistrict%3Dantakalnis',
    );
  });

  it('ne mokinį siunčia į pradžią, mokinį palieka', () => {
    expect(studentAreaRedirect({ role: 'teacher' }, '/mokinys')).toBe('/');
    expect(studentAreaRedirect({ role: 'student' }, '/mokinys')).toBeNull();
  });

  it('po prisijungimo mokinys, mokytojas ir organizacija patenka į savo erdvę, kiti – į pradžią', () => {
    expect(homeFor({ role: 'student' })).toBe('/mokinys');
    expect(homeFor({ role: 'organization' })).toBe('/organizacija');
    expect(homeFor({ role: 'teacher' })).toBe('/mokytojas');
    expect(homeFor({ role: 'school' })).toBe('/mokykla');
    expect(homeFor(null)).toBe('/');
  });
});
