import { describe, expect, it } from 'vitest';
import {
  passwordStrength,
  roleFields,
  studentAgeGroup,
  validateRegistration,
} from '../src/js/validate.js';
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

  it('vardas – tik raidės, tarpai, brūkšnelis ir apostrofas (be nuorodų ir skaičių)', () => {
    expect(validateRegistration({ ...good, firstName: 'Ona-Marija' }).firstName).toBeUndefined();
    expect(validateRegistration({ ...good, lastName: "O'Neil" }).lastName).toBeUndefined();
    expect(validateRegistration({ ...good, firstName: 'www.evil.lt' }).firstName).toBe(
      'register.errorFirstName',
    );
    expect(validateRegistration({ ...good, lastName: 'Jonas2' }).lastName).toBe(
      'register.errorLastName',
    );
  });

  it('mokiniui reikia mokyklos, klasės ir gimimo metų, bet ne kodo', () => {
    const { code, ...rest } = good;
    expect(code).toBeTruthy();
    const student = { ...rest, role: 'student', grade: '9', birthYear: '2010' };
    expect(validateRegistration(student, 2026)).toEqual({});
    expect(Object.keys(validateRegistration({ ...rest, role: 'student' }, 2026))).toEqual([
      'grade',
      'birthYear',
    ]);
    expect(validateRegistration({ ...student, grade: '4' }, 2026).grade).toBe(
      'register.errorGrade',
    );
    expect(validateRegistration({ ...student, birthYear: '2020' }, 2026).birthYear).toBe(
      'register.errorBirthYear',
    );
  });

  it('jaunesniam nei 14 m. mokiniui reikia tėvų el. pašto (ne savo)', () => {
    const student = { ...good, role: 'student', grade: '6', birthYear: '2014' };
    expect(validateRegistration(student, 2026).parentEmail).toBe('form.errorEmail');
    expect(validateRegistration({ ...student, parentEmail: 'ONA@pvz.lt' }, 2026).parentEmail).toBe(
      'register.errorParentSame',
    );
    expect(validateRegistration({ ...student, parentEmail: 'mama@pvz.lt' }, 2026)).toEqual({});
  });

  it('tais metais, kai sueina 14, klausiame apie gimtadienį', () => {
    expect(studentAgeGroup(2011, '', 2026)).toBe('over14');
    expect(studentAgeGroup(2013, '', 2026)).toBe('under14');
    expect(studentAgeGroup(2012, '', 2026)).toBe('ask');
    expect(studentAgeGroup(2012, 'yes', 2026)).toBe('over14');
    expect(studentAgeGroup(2012, 'no', 2026)).toBe('under14');
    const student = { ...good, role: 'student', grade: '8', birthYear: '2012' };
    expect(validateRegistration(student, 2026).birthday).toBe('register.errorBirthday');
    expect(validateRegistration({ ...student, birthday: 'yes' }, 2026)).toEqual({});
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
