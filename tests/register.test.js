import { describe, expect, it } from 'vitest';
import { passwordStrength, roleFields, validateRegistration } from '../src/js/validate.js';
import { messages } from '../src/js/i18n.js';

const good = {
  role: 'organization',
  firstName: 'Ona',
  lastName: 'Onaitė',
  email: 'ona@pvz.lt',
  password: 'slaptazodis1',
  placeName: 'Gyvūnų prieglauda',
  code: '123456789',
  agree: true,
};

describe('validateRegistration', () => {
  it('teisinga organizacijos registracija neturi klaidų', () => {
    expect(validateRegistration(good)).toEqual({});
  });

  it('mokiniui nereikia pavadinimo ir kodo', () => {
    const { placeName, code, ...student } = good;
    expect(placeName && code).toBeTruthy();
    expect(validateRegistration({ ...student, role: 'student' })).toEqual({});
  });

  it('mokytojui reikia mokyklos, bet ne kodo', () => {
    expect(roleFields('teacher')).toEqual(['placeName']);
    const errors = validateRegistration({ ...good, role: 'teacher', placeName: '', code: '' });
    expect(Object.keys(errors)).toEqual(['placeName']);
  });

  it('randa visas klaidas', () => {
    const errors = validateRegistration({ role: 'school', password: 'trumpas', code: '12' });
    expect(Object.keys(errors).sort()).toEqual(
      ['agree', 'code', 'email', 'firstName', 'lastName', 'password', 'placeName'].sort(),
    );
    expect(validateRegistration({ ...good, role: 'admin' }).role).toBe('register.errorRole');
  });

  it('slaptažodis: bent 8 simboliai ir ne daugiau 72 baitų', () => {
    expect(validateRegistration({ ...good, password: '1234567' }).password).toBeTruthy();
    expect(validateRegistration({ ...good, password: 'ž'.repeat(37) }).password).toBeTruthy();
    expect(validateRegistration({ ...good, password: 'ž'.repeat(36) }).password).toBeUndefined();
  });

  it('visi klaidų ir puslapio tekstai išversti', () => {
    const keys = Object.keys(messages.lt).filter((key) => key.startsWith('register.'));
    expect(keys.length).toBeGreaterThan(30);
    for (const key of keys) expect(messages.en[key], key).toBeTruthy();
  });
});

describe('passwordStrength', () => {
  it('tuščias – 0, trumpas – 1, paprastas – 2, ilgas ar įvairus – 3', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('slaptazodis')).toBe(2);
    expect(passwordStrength('Slaptazodis1')).toBe(3);
    expect(passwordStrength('labai ilgas sakinys')).toBe(3);
  });
});
