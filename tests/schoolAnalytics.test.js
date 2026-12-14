import { describe, expect, it } from 'vitest';
import {
  analyticsTotals,
  classPercent,
  filterByStatus,
  sortClasses,
  stateFromResponse,
} from '../src/js/schoolAnalytics.js';

const klass = (name, students, done, inProgress, hours) => ({
  name,
  owner: null,
  requiredHours: 10,
  students,
  done,
  inProgress,
  notStarted: students - done - inProgress,
  hours,
});

const classes = [klass('10a', 4, 3, 1, 45), klass('5b', 5, 1, 2, 20), klass('7a', 0, 0, 0, 0)];

describe('mokyklos analitika', () => {
  it('suskaičiuoja visos mokyklos suvestinę', () => {
    expect(analyticsTotals(classes)).toEqual({
      classes: 3,
      students: 9,
      done: 4,
      inProgress: 3,
      notStarted: 2,
      hours: 65,
      average: 7.2,
      percent: 44,
    });
  });

  it('be klasių – nuliai, ne NaN', () => {
    expect(analyticsTotals([])).toMatchObject({ students: 0, average: 0, percent: 0 });
  });

  it('klasės procentas, tuščia klasė – 0', () => {
    expect(classPercent(classes[0])).toBe(75);
    expect(classPercent(classes[2])).toBe(0);
  });

  it('rikiuoja klases skaičius lygindamas kaip skaičius', () => {
    expect(sortClasses(classes).map((c) => c.name)).toEqual(['5b', '7a', '10a']);
  });

  it('atrenka pagal būseną', () => {
    expect(filterByStatus(classes, 'good').map((c) => c.name)).toEqual(['10a']);
    expect(filterByStatus(classes, 'behind').map((c) => c.name)).toEqual(['5b', '7a']);
    expect(filterByStatus(classes, '')).toHaveLength(3);
  });

  it('serverio atsakymą paverčia puslapio būsena', () => {
    expect(stateFromResponse(200, { ok: true, classes: [] })).toBe('ready');
    expect(stateFromResponse(409, { error: 'classes.needsMigration' })).toBe('needsMigration');
    expect(stateFromResponse(403, { error: 'sch.notApproved' })).toBe('notApproved');
    expect(stateFromResponse(500, {})).toBe('error');
  });
});
