import { describe, expect, it } from 'vitest';
import { classToCsv, progressPercent } from '../src/js/progress.js';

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

describe('classToCsv', () => {
  const klass = {
    name: '10A',
    requiredHours: 10,
    students: [
      { name: 'Jonas', confirmedHours: 4.5, reflections: 1 },
      { name: '=HYPERLINK("x")', confirmedHours: 10, reflections: 2 },
    ],
  };
  const csv = classToCsv(klass, ['Mokinys', 'Klasė', 'Val.', 'Norma', 'Pažanga', 'Refleksijos']);
  const lines = csv.split('\r\n');

  it('naudoja „;“ skirtuką ir lietuvišką dešimtainį kablelį', () => {
    expect(lines[0]).toBe('Mokinys;Klasė;Val.;Norma;Pažanga;Refleksijos');
    expect(lines[1]).toBe('Jonas;10A;4,5;10;45%;1');
  });

  it('apsaugo nuo formulių įterpimo', () => {
    expect(lines[2].startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });
});
