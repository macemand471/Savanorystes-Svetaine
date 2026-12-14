import { describe, expect, it } from 'vitest';
import { classGroup, visibleClasses } from '../src/js/schoolClasses.js';

describe('mokyklos „Visos klasės“', () => {
  it('klasių grupę atpažįsta iš pavadinimo', () => {
    expect(classGroup('5a')).toBe('5-8');
    expect(classGroup('8 c')).toBe('5-8');
    expect(classGroup('9a')).toBe('1-2');
    expect(classGroup('10b')).toBe('1-2');
    expect(classGroup('I a')).toBe('1-2');
    expect(classGroup('IIb')).toBe('1-2');
    expect(classGroup('III a')).toBe('3-4');
    expect(classGroup('iv b')).toBe('3-4');
    expect(classGroup('12a')).toBe('3-4');
    expect(classGroup('Būrelis')).toBe('');
    expect(classGroup('4a')).toBe('');
  });

  it('filtruoja pagal grupę ir būseną, rikiuoja pagal pavadinimą', () => {
    const list = [
      { name: '10a', students: 10, done: 9 },
      { name: '6b', students: 10, done: 1 },
      { name: '5a', students: 10, done: 8 },
      { name: 'III a', students: 10, done: 5 },
    ];
    expect(visibleClasses(list).map((c) => c.name)).toEqual(['5a', '6b', '10a', 'III a']);
    expect(visibleClasses(list, { group: '5-8' }).map((c) => c.name)).toEqual(['5a', '6b']);
    expect(visibleClasses(list, { status: 'good' }).map((c) => c.name)).toEqual(['5a', '10a']);
    expect(visibleClasses(list, { group: '3-4', status: 'progress' }).map((c) => c.name)).toEqual([
      'III a',
    ]);
  });
});
