import { describe, expect, it } from 'vitest';
import { adminSummary, filterUsers, missingMigrations } from '../src/js/admin.js';
import { areaRedirect } from '../src/js/layout.js';
import { homeFor } from '../src/js/auth.js';

const users = [
  { name: 'Ona Mokytoja', email: 'ona@mokykla.lt', role: 'teacher' },
  { name: 'Jonas Mokinys', email: 'jonas@pvz.lt', role: 'student' },
  { name: 'Gyvūnų globa', email: 'info@globa.lt', role: 'organization' },
];

describe('administratoriaus skydelis', () => {
  it('vartotojų paieška pagal vardą, el. paštą ir rolę', () => {
    expect(filterUsers(users)).toHaveLength(3);
    expect(filterUsers(users, 'MOKYTOJA')).toEqual([users[0]]);
    expect(filterUsers(users, '  globa.lt ')).toEqual([users[2]]);
    expect(filterUsers(users, '', 'student')).toEqual([users[1]]);
    expect(filterUsers(users, 'mokytoja', 'student')).toEqual([]);
  });

  it('randa trūkstamas migracijas', () => {
    expect(missingMigrations(['001_a', '002_b'], ['001_a', '002_b', '003_c'])).toEqual(['003_c']);
    expect(missingMigrations(['001_a'], ['001_a'])).toEqual([]);
  });

  it('skaičiuoja vartotojus, laukiančius patvirtinimo ir neatsakytus klausimus', () => {
    const summary = adminSummary({
      roles: { student: 2, teacher: 1, organization: 2, school: 1, admin: 1 },
      organizations: [{ approvedAt: null }, { approvedAt: '2026-12-09 10:00:00' }],
      schools: [{ approvedAt: null }],
      questions: [{ answeredAt: null }, { answeredAt: '2026-12-09 10:00:00' }],
    });
    expect(summary).toEqual({ users: 7, waiting: 2, questions: 1 });
  });

  it('administratorius gali atidaryti bet kurią erdvę, kiti – tik savo', () => {
    const admin = { role: 'admin' };
    expect(areaRedirect(admin, '/admin', 'admin')).toBeNull();
    expect(areaRedirect(admin, '/mokinys', 'student')).toBeNull();
    expect(areaRedirect(admin, '/organizacija', 'organization')).toBeNull();
    expect(areaRedirect({ role: 'teacher' }, '/admin', 'admin')).toBe('/');
    expect(areaRedirect(null, '/admin', 'admin')).toBe('/prisijungti?next=%2Fadmin');
  });

  it('po prisijungimo administratorius patenka į /admin', () => {
    expect(homeFor({ role: 'admin' })).toBe('/admin');
  });
});
