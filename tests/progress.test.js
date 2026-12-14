import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  classStatus,
  classToCsv,
  classToXlsxSheet,
  downloadCsv,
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

describe('classToCsv', () => {
  const klass = {
    name: '10A',
    requiredHours: 10,
    students: [
      { name: 'Jonas', confirmedHours: 4.5 },
      { name: '=HYPERLINK("x")', confirmedHours: 10 },
    ],
  };
  const csv = classToCsv(klass, ['Mokinys', 'Klasė', 'Val.', 'Norma', 'Pažanga']);
  const lines = csv.split('\r\n');

  it('naudoja „;“ skirtuką ir lietuvišką dešimtainį kablelį', () => {
    expect(lines[0]).toBe('Mokinys;Klasė;Val.;Norma;Pažanga');
    expect(lines[1]).toBe('Jonas;10A;4,5;10;45%');
  });

  it('apsaugo nuo formulių įterpimo', () => {
    expect(lines[2].startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });

  it('prideda būsenos stulpelį, kai duoti būsenų tekstai', () => {
    const labels = { done: 'Įvykdyta', progress: 'Vyksta', notStarted: 'Nepradėta' };
    const withStatus = classToCsv(klass, ['M', 'K', 'V', 'N', 'P', 'B'], labels).split('\r\n');
    expect(withStatus[1]).toBe('Jonas;10A;4,5;10;45%;Vyksta');
    expect(withStatus[2].endsWith(';Įvykdyta')).toBe(true);
  });

  it('norma su puse valandos irgi su kableliu (kitaip Excel ją paverstų data)', () => {
    const half = classToCsv({ ...klass, requiredHours: 12.5 }, ['M', 'K', 'V', 'N', 'P']);
    expect(half.split('\r\n')[1]).toBe('Jonas;10A;4,5;12,5;36%');
  });
});

describe('downloadCsv', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('nuorodą panaikina ne iškart, o po pauzės (kitaip Safari nutraukia atsisiuntimą)', () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    downloadCsv('voluntis-8b.csv', 'a;b');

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
