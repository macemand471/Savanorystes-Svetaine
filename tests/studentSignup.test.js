import { describe, expect, it } from 'vitest';
import {
  hoursFromActivities,
  requiredHoursFor,
  signupState,
  upcomingRegisteredIds,
} from '../src/js/studentSignup.js';

const student = { role: 'student', consent: 'ok' };
const item = { id: 5, spots: 10, spotsLeft: 3 };

describe('signupState', () => {
  it('neprisijungęs ir ne mokinys užsirašyti negali', () => {
    expect(signupState(item, null, new Set())).toBe('guest');
    expect(signupState(item, { role: 'teacher' }, new Set())).toBe('other');
  });

  it('nepatvirtinus el. pašto – needsEmail, net jei yra sutikimas', () => {
    const blocked = { ...student, emailBlocked: true };
    expect(signupState(item, blocked, new Set())).toBe('needsEmail');
  });

  it('be tėvų sutikimo – needsConsent, bet jau užsirašytos veiklos atsisakyti galima', () => {
    const pending = { role: 'student', consent: 'pending' };
    expect(signupState(item, pending, new Set())).toBe('needsConsent');
    expect(signupState(item, pending, new Set([5]))).toBe('registered');
  });

  it('iki 14 m.: tėvai sutiko, bet dar ne patvirtinto mokytojo klasėje – needsClass', () => {
    const noClass = { role: 'student', consent: 'needsClass' };
    expect(signupState(item, noClass, new Set())).toBe('needsClass');
    expect(signupState(item, noClass, new Set([5]))).toBe('registered');
  });

  it('pilna veikla ir laisva veikla', () => {
    expect(signupState({ ...item, spotsLeft: 0 }, student, new Set())).toBe('full');
    expect(signupState(item, student, new Set())).toBe('open');
    expect(signupState(item, student, new Set([5]))).toBe('registered');
  });
});

describe('mokinio veiklos', () => {
  const activities = [
    { id: 1, status: 'confirmed', hours: 2, upcoming: false },
    { id: 2, status: 'registered', hours: 1.5, upcoming: false },
    { id: 3, status: 'registered', hours: 3, upcoming: true },
    { id: 4, status: 'rejected', hours: 2, upcoming: false },
    { id: 5, status: 'registered', hours: 4, upcoming: false, cancelled: true },
    { id: 6, status: 'confirmed', hours: 5, upcoming: false, currentYear: false },
  ];

  it('valandos: patvirtintos ir laukiančios (būsimos, atmestos, atšauktos ir praėjusių mokslo metų neskaičiuojamos)', () => {
    expect(hoursFromActivities(activities)).toEqual({ confirmed: 2, pending: 1.5 });
    expect(hoursFromActivities(null)).toEqual({ confirmed: 0, pending: 0 });
  });

  it('pažymimos tik būsimos veiklos, į kurias užsirašyta', () => {
    expect([...upcomingRegisteredIds(activities)]).toEqual([3]);
  });
});

describe('requiredHoursFor', () => {
  it('klasės norma, jei mokinys klasėje', () => {
    expect(requiredHoursFor({ requiredHours: 20 }, 10)).toBe(20);
    expect(requiredHoursFor({ requiredHours: 7.5 }, 10)).toBe(7.5);
  });

  it('be klasės ar be normos – numatyta', () => {
    expect(requiredHoursFor(null, 10)).toBe(10);
    expect(requiredHoursFor({ requiredHours: 0 }, 10)).toBe(10);
  });
});
