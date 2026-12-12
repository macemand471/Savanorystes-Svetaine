import { describe, expect, it } from 'vitest';
import { homeFor } from '../src/js/auth.js';
import { areaRedirect, areaSwitchLink } from '../src/js/layout.js';
import { schoolWaitsApproval } from '../src/js/schoolActivities.js';

describe('mokyklos erdvė', () => {
  it('mokykla po prisijungimo patenka į savo erdvę', () => {
    expect(homeFor({ role: 'school' })).toBe('/mokykla');
  });

  it('į mokyklos erdvę patenka tik mokykla (ir administratorius)', () => {
    expect(areaRedirect(null, '/mokykla', 'school')).toBe('/prisijungti?next=%2Fmokykla');
    expect(areaRedirect({ role: 'teacher' }, '/mokykla', 'school')).toBe('/');
    expect(areaRedirect({ role: 'student' }, '/mokykla/veiklos', 'school')).toBe('/');
    expect(areaRedirect({ role: 'school' }, '/mokykla', 'school')).toBeNull();
    expect(areaRedirect({ role: 'admin' }, '/mokykla', 'school')).toBeNull();
  });

  it('viešame puslapyje mokyklai rodoma nuoroda „Valdymo skydelis“ į /mokykla', () => {
    expect(areaSwitchLink({ role: 'school' }, false)).toEqual({
      href: '/mokykla',
      key: 'nav.controlPanel',
    });
  });

  it('pranešimas „dar tikrina komanda“ – tik nepatvirtintai mokyklai', () => {
    expect(schoolWaitsApproval({ role: 'school', schoolApproved: false })).toBe(true);
    expect(schoolWaitsApproval({ role: 'school' })).toBe(true);
    expect(schoolWaitsApproval({ role: 'school', schoolApproved: true })).toBe(false);
    expect(schoolWaitsApproval({ role: 'teacher' })).toBe(false);
    // Mokytojas, kurio dar nepatvirtino nei mokykla, nei komanda.
    expect(schoolWaitsApproval({ role: 'teacher', teacherApproved: false })).toBe(true);
    expect(schoolWaitsApproval({ role: 'teacher', teacherApproved: true })).toBe(false);
    expect(schoolWaitsApproval(null)).toBe(false);
  });
});
