import { describe, expect, it } from 'vitest';
import { createClassHref, homeFor } from '../src/js/auth.js';
import { areaRedirect } from '../src/js/layout.js';
import { validateSchoolActivity } from '../src/js/validate.js';

describe('mokytojo erdvė', () => {
  it('mokytojas po prisijungimo patenka į savo erdvę', () => {
    expect(homeFor({ role: 'teacher' })).toBe('/mokytojas');
  });

  it('neprisijungusį siunčia prisijungti, kitą rolę – į pradžią', () => {
    expect(areaRedirect(null, '/mokytojas', 'teacher')).toBe('/prisijungti?next=%2Fmokytojas');
    expect(areaRedirect({ role: 'student' }, '/mokytojas', 'teacher')).toBe('/');
    expect(areaRedirect({ role: 'teacher' }, '/mokytojas', 'teacher')).toBeNull();
  });

  it('mokyklos veikla: reikia pavadinimo, datos, laiko, valandų, vietų ir bent vienos klasės', () => {
    const ok = {
      title: 'Kiemo talka',
      date: '2027-01-10',
      time: '14:30',
      hours: '1,5',
      spots: '20',
      classIds: [1],
    };
    expect(validateSchoolActivity(ok, '2026-12-09')).toEqual({});
    expect(validateSchoolActivity({ ...ok, classIds: [] }, '2026-12-09')).toEqual({
      classIds: 'tch.errorClasses',
    });
    expect(validateSchoolActivity({ ...ok, date: '2026-12-01' }, '2026-12-09').date).toBeTruthy();
    expect(validateSchoolActivity({ ...ok, time: '' }, '2026-12-09')).toEqual({
      time: 'orgs.errorTime',
    });
    expect(validateSchoolActivity({ ...ok, time: '25:00' }, '2026-12-09').time).toBeTruthy();
  });

  it('„Sukurti klasę“ viešame puslapyje: neprisijungusį veda prisijungti, mokytoją – į jo erdvę', () => {
    expect(createClassHref(null)).toBe('/prisijungti?next=%2Fmokytojas');
    expect(createClassHref({ role: 'student' })).toBe('/prisijungti?next=%2Fmokytojas');
    expect(createClassHref({ role: 'teacher' })).toBe('/mokytojas');
  });
});
