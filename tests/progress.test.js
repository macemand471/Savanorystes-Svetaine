import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classStatus,
  classToDocx,
  classToXlsxSheet,
  diaryEntries,
  diaryXlsxSheet,
  downloadXlsx,
  REVOKE_DELAY_MS,
  filterClasses,
  generateClassCode,
  progressPercent,
  schoolTotals,
  studentStatus,
} from '../src/js/progress.js';
import { sampleSchool } from '../src/data/sampleSchool.js';

describe('progressPercent', () => {
  it('skaičiuoja procentus ir neviršija 100', () => {
    expect(progressPercent(5, 10)).toBe(50);
    expect(progressPercent(12, 10)).toBe(100);
    expect(progressPercent(0, 10)).toBe(0);
    expect(progressPercent(-3, 10)).toBe(0);
  });

  it('be normos laiko užbaigtu', () => {
    expect(progressPercent(0, 0)).toBe(100);
  });
});

describe('mokinio ir klasės būsena', () => {
  it('mokinio būsena pagal valandas', () => {
    expect(studentStatus(10, 10)).toBe('done');
    expect(studentStatus(4.5, 10)).toBe('progress');
    expect(studentStatus(0, 10)).toBe('notStarted');
  });

  it('klasės būsena pagal įvykdžiusių dalį', () => {
    expect(classStatus({ students: 10, done: 7 })).toBe('good');
    expect(classStatus({ students: 10, done: 4 })).toBe('progress');
    expect(classStatus({ students: 10, done: 3 })).toBe('behind');
    expect(classStatus({ students: 0, done: 0 })).toBe('behind');
  });

  it('mokyklos suvestinė', () => {
    const totals = schoolTotals([
      { students: 20, done: 10 },
      { students: 30, done: 30 },
    ]);
    expect(totals).toEqual({ classes: 2, students: 50, done: 40, percent: 80 });
    expect(schoolTotals([]).percent).toBe(0);
  });

  it('filtruoja klases pagal grupę ir būseną', () => {
    const all = filterClasses(sampleSchool.classes);
    expect(all).toHaveLength(sampleSchool.classes.length);
    const gym = filterClasses(sampleSchool.classes, { group: '3-4' });
    expect(gym.every((c) => c.group === '3-4')).toBe(true);
    const behind = filterClasses(sampleSchool.classes, { status: 'behind' });
    expect(behind.length).toBeGreaterThan(0);
    expect(behind.every((c) => classStatus(c) === 'behind')).toBe(true);
  });
});

describe('generateClassCode', () => {
  it('sukuria 6 simbolių kodą be painių raidžių', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateClassCode();
      expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    }
  });

  it('naudoja duotą atsitiktinumo funkciją', () => {
    expect(generateClassCode(() => 0)).toBe('AAAAAA');
  });
});

const diary = {
  sheetName: 'Dienynui',
  title: 'Veiklos el. dienynui',
  note: 'Viena eilutė – vienas įrašas.',
  headers: ['Data', 'Veikla', 'Partneris', 'Valandos', 'Mokinių', 'Mokiniai'],
  empty: 'Patvirtintų valandų dar nėra.',
  school: 'Pavyzdinė gimnazija',
};

describe('veiklos el. dienynui', () => {
  const record = (title, date, hours, organization) => ({
    source: organization ? 'organization' : 'school',
    ...(organization && { organization: { lt: organization, en: organization } }),
    activity: { lt: title, en: title },
    date,
    hours,
  });
  const walk = record('Šunų vedžiojimas', '2026-11-20', 2.5, 'Prieglauda');
  const students = (...lists) =>
    lists.map(([name, ...confirmed], id) => ({ id, name, confirmed, confirmedHours: 0 }));
  const entries = (list) => diaryEntries({ students: list }, 'lt', diary.school);

  it('viena veikla – viena eilutė su visais jos mokiniais pagal abėcėlę', () => {
    expect(entries(students(['Jonas', walk], ['Austėja', walk], ['Žygis']))).toEqual([
      {
        date: '2026-11-20',
        activity: 'Šunų vedžiojimas',
        partner: 'Prieglauda',
        hours: 2.5,
        students: ['Austėja', 'Jonas'],
      },
    ]);
  });

  it('skirtingos valandos toje pačioje veikloje – atskiros eilutės', () => {
    const list = entries(students(['Jonas', walk], ['Austėja', { ...walk, hours: 1 }]));
    expect(list.map((e) => [e.hours, e.students])).toEqual([
      [2.5, ['Jonas']],
      [1, ['Austėja']],
    ]);
  });

  it('dvi vienodos to paties mokinio veiklos nesusilieja, bendravardžiai – irgi', () => {
    expect(entries(students(['Jonas', walk, walk]))).toHaveLength(2);
    expect(entries(students(['Jonas', walk], ['Jonas', walk]))[0].students).toHaveLength(2);
  });

  it('seniausios pirmos, o mokyklos veikla – su mokyklos pavadinimu', () => {
    const list = entries(students(['Jonas', walk, record('Talka', '2026-10-01', 3)]));
    expect(list.map((e) => e.partner)).toEqual(['Pavyzdinė gimnazija', 'Prieglauda']);
  });

  it('Excel lape valandos – skaičius, o be valandų – paaiškinimas', () => {
    const sheet = (list) =>
      diaryXlsxSheet({ name: '8B', students: list }, { language: 'lt', diary });
    expect(sheet(students(['Jonas', walk])).rows[4].map((cell) => cell.value)).toEqual([
      '2026-11-20',
      'Šunų vedžiojimas',
      'Prieglauda',
      2.5,
      1,
      'Jonas',
    ]);
    expect(sheet([]).rows[4][0].value).toBe(diary.empty);
  });
});

describe('classToDocx', () => {
  const klass = {
    name: '10A',
    requiredHours: 10,
    students: [
      { name: 'Jonas', confirmedHours: 4.5 },
      { name: 'Austėja', confirmedHours: 10 },
    ],
  };
  const text = new TextDecoder().decode(
    classToDocx(klass, {
      title: 'Socialinė-pilietinė veikla',
      dateLabel: 'Atsisiųsta',
      date: '2026-12-14',
      headers: ['Mokinys', 'Klasė', 'Val.', 'Norma', 'Pažanga', 'Būsena'],
      status: { done: 'Įvykdyta', progress: 'Vyksta', notStarted: 'Nepradėta' },
      doneLabel: 'Normą įvykdė',
      of: 'iš',
      formatNumber: (n) => String(n).replace('.', ','),
      language: 'lt',
      diary,
    }),
  );

  it('Word dokumente – mokiniai, valandos su kableliu ir suvestinė', () => {
    expect(text).toContain('word/document.xml');
    expect(text).toContain('Socialinė-pilietinė veikla · 10A');
    expect(text).toContain('>4,5<');
    expect(text).toContain('Normą įvykdė: 1 iš 2');
  });

  it('mokiniai surikiuoti pagal abėcėlę', () => {
    expect(text.indexOf('Austėja')).toBeLessThan(text.indexOf('Jonas'));
  });
});

describe('failo atsisiuntimas', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('nuorodą panaikina ne iškart, o po pauzės (kitaip Safari nutraukia atsisiuntimą)', () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadXlsx('voluntis-8b.xlsx', new Uint8Array([1]));

    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(REVOKE_DELAY_MS);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});

describe('classToXlsxSheet', () => {
  const klass = {
    name: '8B',
    requiredHours: 10,
    students: [
      { name: 'Žygimantas', confirmedHours: 0 },
      { name: 'Austėja', confirmedHours: 12 },
      { name: 'Jonas', confirmedHours: 4.5 },
    ],
  };
  const sheet = classToXlsxSheet(klass, {
    title: 'Socialinė-pilietinė veikla',
    dateLabel: 'Atsisiųsta',
    date: '2026-12-14',
    headers: ['Mokinys', 'Klasė', 'Valandos', 'Norma', 'Pažanga', 'Būsena'],
    status: { done: 'Įvykdyta', progress: 'Vyksta', notStarted: 'Nepradėta' },
    doneLabel: 'Normą įvykdė',
    of: 'iš',
  });
  const values = (row) => row.map((cell) => cell.value);

  it('viršuje pavadinimas su klase, po jo stulpelių pavadinimai', () => {
    expect(sheet.rows[0][0].value).toBe('Socialinė-pilietinė veikla · 8B');
    expect(values(sheet.rows[3])).toEqual([
      'Mokinys',
      'Klasė',
      'Valandos',
      'Norma',
      'Pažanga',
      'Būsena',
    ]);
  });

  it('mokiniai surikiuoti pagal abėcėlę, valandos ir pažanga – skaičiai', () => {
    expect(values(sheet.rows[4])).toEqual(['Austėja', '8B', 12, 10, 1, 'Įvykdyta']);
    expect(values(sheet.rows[5])).toEqual(['Jonas', '8B', 4.5, 10, 0.45, 'Vyksta']);
    expect(values(sheet.rows[6])).toEqual(['Žygimantas', '8B', 0, 10, 0, 'Nepradėta']);
  });

  it('apačioje suvestinė', () => {
    expect(sheet.rows.at(-1)[0].value).toBe('Normą įvykdė: 1 iš 3');
  });
});
