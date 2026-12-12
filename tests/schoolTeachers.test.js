import { describe, expect, it } from 'vitest';
import { splitTeachers, stateFromResponse, teacherSummary } from '../src/js/schoolTeachers.js';

const teacher = {
  id: 7,
  name: 'Rūta Mokytoja',
  status: 'confirmed',
  classes: [
    {
      id: 1,
      name: '7b',
      requiredHours: 10,
      students: [
        { name: 'Lukas', grade: 7, hours: 12 },
        { name: 'Ieva', grade: 7, hours: 3 },
      ],
    },
    { id: 2, name: '8a', requiredHours: 5, students: [{ name: 'Rokas', grade: 8, hours: 5 }] },
  ],
};

describe('mokyklos mokytojai', () => {
  it('atskiria laukiančius ir patvirtintus mokytojus', () => {
    const waiting = { id: 8, name: 'Petras', status: 'waiting', classes: [] };
    expect(splitTeachers([teacher, waiting])).toEqual({ waiting: [waiting], confirmed: [teacher] });
  });

  it('suskaičiuoja klases, mokinius ir kiek įvykdė normą', () => {
    expect(teacherSummary(teacher)).toEqual({ classes: 2, students: 3, done: 2 });
    expect(teacherSummary({ classes: [] })).toEqual({ classes: 0, students: 0, done: 0 });
  });

  it('serverio atsakymą paverčia skilties būsena', () => {
    expect(stateFromResponse(200, { ok: true, teachers: [] })).toBe('ready');
    expect(stateFromResponse(409, { error: 'sch.needsMigration' })).toBe('needsMigration');
    expect(stateFromResponse(403, { error: 'sch.notApproved' })).toBe('notApproved');
    expect(stateFromResponse(403, { error: 'role' })).toBe('error');
    expect(stateFromResponse(500, {})).toBe('error');
  });
});
