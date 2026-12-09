import { describe, expect, it } from 'vitest';
import { activityStatus, addActivity, loadActivities } from '../src/js/schoolActivities.js';

// Paprasta atminties „saugykla“ vietoj localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

describe('mokyklos veiklos', () => {
  it('pradžioje veiklų nėra, sukurta veikla išsaugoma', () => {
    const storage = memoryStorage();
    expect(loadActivities(storage)).toEqual([]);
    const values = {
      title: ' Kiemo talka ',
      date: '2027-01-20',
      hours: '1,5',
      spots: '15',
      classIds: [1],
    };
    const created = addActivity(values, storage);
    expect(created).toMatchObject({ id: 1, title: 'Kiemo talka', hours: 1.5, spots: 15 });
    expect(loadActivities(storage)).toHaveLength(1);
  });

  it('sugadintas įrašas netrukdo – grąžinamas tuščias sąrašas', () => {
    const storage = memoryStorage();
    storage.setItem('voluntis.teacherActivities', '{blogai');
    expect(loadActivities(storage)).toEqual([]);
  });

  it('būsena pagal datą', () => {
    expect(activityStatus('2026-12-01', '2026-12-09')).toBe('past');
    expect(activityStatus('2026-12-09', '2026-12-09')).toBe('upcoming');
  });
});
