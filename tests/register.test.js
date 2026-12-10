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

  it('mokiniui reikia mokyklos, klasės ir amžiaus, bet ne kodo', () => {
    const { code, ...rest } = good;
    expect(code).toBeTruthy();
    const student = { ...rest, role: 'student', grade: '9', age: 'over14' };
    expect(validateRegistration(student)).toEqual({});
    expect(Object.keys(validateRegistration({ ...rest, role: 'student' }))).toEqual([
      'grade',
      'age',
    ]);
    expect(validateRegistration({ ...student, grade: '4' }).grade).toBe('register.errorGrade');
  });

  it('jaunesniam nei 14 m. mokiniui reikia tėvų el. pašto (ne savo)', () => {
    const student = { ...good, role: 'student', grade: '6', age: 'under14' };
    expect(validateRegistration(student).parentEmail).toBe('form.errorEmail');
    expect(validateRegistration({ ...student, parentEmail: 'ONA@pvz.lt' }).parentEmail).toBe(
      'register.errorParentSame',
    );
    expect(validateRegistration({ ...student, parentEmail: 'mama@pvz.lt' })).toEqual({});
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
