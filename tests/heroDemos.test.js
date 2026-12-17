import { describe, expect, it } from 'vitest';
import { hoursPercent, hoursStatus, sortBehindFirst } from '../src/js/heroDemos.js';
import { sampleClassHours } from '../src/data/heroDemos.js';

describe('mokytojų puslapio pavyzdys: mokinių valandos', () => {
  it('būsena: įvykdė, vyksta (bent pusė) arba atsilieka', () => {
    expect(hoursStatus(20, 20)).toBe('good');
    expect(hoursStatus(25, 20)).toBe('good');
    expect(hoursStatus(10, 20)).toBe('progress');
    expect(hoursStatus(9, 20)).toBe('behind');
  });

  it('procentai neviršija 100', () => {
    expect(hoursPercent(14, 20)).toBe(70);
    expect(hoursPercent(30, 20)).toBe(100);
  });

  it('atsiliekantys viršuje, po lygiai – pradinė tvarka, sąrašas nepakeičiamas', () => {
    const names = sortBehindFirst(sampleClassHours.students).map((s) => s.name);
    expect(names).toEqual(['Ieva M.', 'Darius P.', 'Tomas L.', 'Rasa K.', 'Lina B.']);
    expect(sampleClassHours.students[0].name).toBe('Rasa K.');
  });
});
