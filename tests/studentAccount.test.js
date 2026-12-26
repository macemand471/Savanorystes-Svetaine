import { describe, expect, it, vi } from 'vitest';
import { validateDeletion, validatePasswordChange } from '../src/js/studentAccount.js';
import { fetchSchoolNames } from '../src/js/school-picker.js';
import { validateSchoolAndGrade } from '../src/js/validate.js';

describe('mokinio paskyra', () => {
  it('mokykla ir klasė: 2–150 simbolių ir 5–12 klasė', () => {
    expect(validateSchoolAndGrade({ placeName: 'Žirmūnų gimnazija', grade: '8' })).toEqual({});
    expect(validateSchoolAndGrade({ placeName: ' A ', grade: '' })).toEqual({
      placeName: 'register.errorPlaceName',
      grade: 'register.errorGrade',
    });
    expect(validateSchoolAndGrade({ placeName: 'x'.repeat(151), grade: 4 })).toEqual({
      placeName: 'register.errorPlaceName',
      grade: 'register.errorGrade',
    });
  });

  it('slaptažodis: reikia dabartinio ir tinkamo naujo', () => {
    expect(
      validatePasswordChange({ currentPassword: 'senas', password: 'naujas-ilgas-7' }),
    ).toEqual({});
    expect(validatePasswordChange({ currentPassword: '', password: 'trumpas' })).toEqual({
      currentPassword: 'login.errorPassword',
      password: 'register.errorPassword',
    });
  });

  it('trynimas: be slaptažodžio nesiunčiama', () => {
    expect(validateDeletion({ password: '' })).toEqual({ password: 'login.errorPassword' });
    expect(validateDeletion({ password: 'x' })).toEqual({});
  });

  it('mokyklų sąrašo nepavykus gauti – tuščias sąrašas', async () => {
    const ok = vi.fn().mockResolvedValue({ json: async () => ({ schools: ['Licėjus'] }) });
    expect(await fetchSchoolNames(ok)).toEqual(['Licėjus']);
    expect(await fetchSchoolNames(vi.fn().mockRejectedValue(new Error('tinklas')))).toEqual([]);
  });
});
