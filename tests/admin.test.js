import { describe, expect, it } from 'vitest';
import {
  adminSummary,
  agoText,
  cronHealth,
  deleteQuestionKey,
  errorsHealth,
  mailHealth,
  pickActiveSection,
  filterUsers,
  missingMigrations,
  placeStatus,
  rejectionReasonError,
  withoutPlace,
  withoutQuestion,
  withoutUser,
} from '../src/js/admin.js';
import { areaRedirect, areaSwitchHref, showAdminLink } from '../src/js/layout.js';
import { homeFor } from '../src/js/auth.js';

const users = [
  { name: 'Ona Mokytoja', email: 'ona@mokykla.lt', role: 'teacher' },
  { name: 'Jonas Mokinys', email: 'jonas@pvz.lt', role: 'student' },
  { name: 'Gyvūnų globa', email: 'info@globa.lt', role: 'organization' },
];

describe('administratoriaus skydelis', () => {
  it('trinant mokytoją, organizaciją ar mokyklą įspėjama apie dingstančias valandas', () => {
    expect(deleteQuestionKey('teacher')).toBe('adm.deleteAskTeacher');
    expect(deleteQuestionKey('organization')).toBe('adm.deleteAskPlace');
    expect(deleteQuestionKey('school')).toBe('adm.deleteAskPlace');
    expect(deleteQuestionKey('student')).toBe('adm.deleteAsk');
  });

  it('vartotojų paieška pagal vardą, el. paštą ir rolę', () => {
    expect(filterUsers(users)).toHaveLength(3);
    expect(filterUsers(users, 'MOKYTOJA')).toEqual([users[0]]);
    expect(filterUsers(users, '  globa.lt ')).toEqual([users[2]]);
    expect(filterUsers([{ name: 'Rūta Žukė', email: 'r@z.lt' }], 'ruta zuke')).toHaveLength(1);
    expect(filterUsers(users, '', 'student')).toEqual([users[1]]);
    expect(filterUsers(users, 'mokytoja', 'student')).toEqual([]);
  });

  it('ištrintas vartotojas dingsta iš sąrašų ir skaičių kartu su organizacija', () => {
    const org = { id: 7, name: 'Rūta Globėja', email: 'info@globa.lt', role: 'organization' };
    const after = withoutUser(
      {
        users: [org, { id: 8, email: 'ona@mokykla.lt', role: 'teacher' }],
        roles: { organization: 1, teacher: 1 },
        organizations: [
          { id: 1, email: 'info@globa.lt' },
          { id: 2, email: 'kita@org.lt' },
        ],
        schools: [],
      },
      org,
    );
    expect(after.users.map((u) => u.id)).toEqual([8]);
    expect(after.roles).toEqual({ organization: 0, teacher: 1 });
    expect(after.organizations).toEqual([{ id: 2, email: 'kita@org.lt' }]);
  });

  it('ištrinta atmesta mokykla dingsta kartu su paskyra, klausimas – iš klausimų', () => {
    const overview = {
      users: [
        { id: 5, email: 'mokykla@pvz.lt', role: 'school' },
        { id: 6, email: 'ona@mokykla.lt', role: 'teacher' },
      ],
      roles: { school: 1, teacher: 1 },
      organizations: [],
      schools: [{ id: 3, email: 'mokykla@pvz.lt', rejectedAt: '2026-12-12' }],
      questions: [{ id: 1 }, { id: 2 }],
    };
    const after = withoutPlace(overview, 'school', overview.schools[0]);
    expect(after.schools).toEqual([]);
    expect(after.users.map((u) => u.id)).toEqual([6]);
    expect(after.roles).toEqual({ school: 0, teacher: 1 });
    expect(withoutQuestion(overview, { id: 1 }).questions).toEqual([{ id: 2 }]);
  });

  it('meniu paryškina tą dalį, kuri jau pakilo po viršaus juosta', () => {
    const sections = (users, questions) => [
      { key: 'top', top: -Infinity },
      { key: 'vartotojai', top: users },
      { key: 'klausimai', top: questions },
    ];
    expect(pickActiveSection(sections(900, 1800), 100)).toBe('top');
    expect(pickActiveSection(sections(80, 900), 100)).toBe('vartotojai');
    expect(pickActiveSection(sections(-900, 40), 100)).toBe('klausimai');
    expect(pickActiveSection([], 100)).toBeNull();
  });

  it('randa trūkstamas migracijas', () => {
    expect(missingMigrations(['001_a', '002_b'], ['001_a', '002_b', '003_c'])).toEqual(['003_c']);
    expect(missingMigrations(['001_a'], ['001_a'])).toEqual([]);
  });

  it('skaičiuoja vartotojus, laukiančius patvirtinimo ir neatsakytus klausimus', () => {
    const summary = adminSummary({
      roles: { student: 2, teacher: 1, organization: 2, school: 1, admin: 1 },
      organizations: [
        { approvedAt: null },
        { approvedAt: '2026-12-09 10:00:00' },
        { approvedAt: null, rejectedAt: '2026-12-09 11:00:00' },
      ],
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

  it('organizacijos būsena: patvirtinta, atmesta arba laukia', () => {
    expect(placeStatus({ approvedAt: '2026-12-09 10:00:00', rejectedAt: null })).toBe('approved');
    expect(placeStatus({ approvedAt: null, rejectedAt: '2026-12-09 10:00:00' })).toBe('rejected');
    expect(placeStatus({ approvedAt: null })).toBe('waiting');
  });

  it('mokytoją patvirtina komanda arba jo mokykla', () => {
    expect(placeStatus({ approvedAt: null, schoolConfirmed: true })).toBe('approved');
    expect(placeStatus({ approvedAt: null, schoolConfirmed: false })).toBe('waiting');
  });

  it('atmetimo priežastis privaloma: 5–500 simbolių', () => {
    expect(rejectionReasonError('')).toBe('adm.rejectReasonError');
    expect(rejectionReasonError('   abc  ')).toBe('adm.rejectReasonError');
    expect(rejectionReasonError('Neradome tokio kodo.')).toBeNull();
    expect(rejectionReasonError('a'.repeat(501))).toBe('adm.rejectReasonError');
  });

  it('„Administratoriaus skydelis“ rodomas administratoriui visur, išskyrus patį skydelį', () => {
    const admin = { role: 'admin' };
    expect(showAdminLink(admin, undefined)).toBe(true);
    expect(showAdminLink(admin, 'student')).toBe(true);
    expect(showAdminLink(admin, 'organization')).toBe(true);
    expect(showAdminLink(admin, 'admin')).toBe(false);
    expect(showAdminLink({ role: 'teacher' }, undefined)).toBe(false);
    expect(showAdminLink(null, undefined)).toBe(false);
    // Viešame puslapyje antro „Valdymo skydelis“ mygtuko nebereikia, skydelyje jo irgi nėra.
    expect(areaSwitchHref(admin, false)).toBeNull();
    expect(areaSwitchHref(admin, true)).toBeNull();
  });
});

describe('būsena: cron, laiškų eilė, klaidos', () => {
  const run = (ok, minutesAgo) => ({ ok, minutesAgo, sent: 0, seconds: 1 });

  it('cron: nepaleista migracija, dar nė karto, gerai, seniai, klaida', () => {
    expect(cronHealth(null)).toBe('missing');
    expect(cronHealth({ last: null, lastOkMinutesAgo: null })).toBe('never');
    expect(cronHealth({ last: run(true, 30), lastOkMinutesAgo: 30 })).toBe('ok');
    expect(cronHealth({ last: run(true, 300), lastOkMinutesAgo: 300 })).toBe('late');
    expect(cronHealth({ last: run(false, 5), lastOkMinutesAgo: 65 })).toBe('failed');
  });

  it('cron: nebaigtas paleidimas – klaida tik po 10 min.', () => {
    expect(cronHealth({ last: run(null, 2), lastOkMinutesAgo: 62 })).toBe('ok');
    expect(cronHealth({ last: run(null, 30), lastOkMinutesAgo: 90 })).toBe('failed');
  });

  it('laiškai: nepavykę ir per ilgai laukiantys – įspėjimas', () => {
    const mail = { waiting: 0, retrying: 0, failed: 0, sent24h: 3, oldestMinutes: null };
    expect(mailHealth(null)).toBe('missing');
    expect(mailHealth(mail)).toBe('ok');
    expect(mailHealth({ ...mail, oldestMinutes: 5 })).toBe('ok');
    expect(mailHealth({ ...mail, oldestMinutes: 500 })).toBe('late');
    expect(mailHealth({ ...mail, failed: 1 })).toBe('failed');
  });

  it('klaidos: įspėjame, jei buvo per paskutinę parą', () => {
    expect(errorsHealth(null)).toBe('missing');
    expect(errorsHealth({ day: 0, week: 4, recent: [] })).toBe('ok');
    expect(errorsHealth({ day: 2, week: 4, recent: [] })).toBe('failed');
  });

  it('„prieš kiek laiko“ tekstas', () => {
    expect(agoText(0, 'lt')).toBe('ką tik');
    expect(agoText(5, 'lt')).toBe('prieš 5 min.');
    expect(agoText(150, 'lt')).toBe('prieš 2 val.');
    expect(agoText(60 * 24 * 3, 'en')).toBe('3 d ago');
  });
});
