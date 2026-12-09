import { describe, expect, it } from 'vitest';
import {
  activityStatus,
  addActivity,
  listStatus,
  loadActivities,
  setActivityCancelled,
  updateActivity,
} from '../src/js/schoolActivities.js';
import { upcomingClassActivities } from '../src/js/studentClass.js';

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

  it('veiklą galima redaguoti', () => {
    const storage = memoryStorage();
    const base = { title: 'Talka', date: '2027-01-20', hours: '2', spots: '10', classIds: [1] };
    const { id } = addActivity(base, storage);
    updateActivity(
      id,
      { ...base, title: ' Didžioji talka ', hours: '2,5', classIds: [1, 2] },
      storage,
    );
    expect(loadActivities(storage)[0]).toMatchObject({
      title: 'Didžioji talka',
      hours: 2.5,
      classIds: [1, 2],
      registered: 0,
    });
  });

  it('atšaukta veikla lieka sąraše, bet mokiniai jos nemato; ją galima atkurti', () => {
    const storage = memoryStorage();
    const base = { title: 'Talka', date: '2027-01-20', hours: '2', spots: '10', classIds: [1] };
    const { id } = addActivity(base, storage);
    setActivityCancelled(id, true, storage);
    const [cancelled] = loadActivities(storage);
    expect(listStatus(cancelled, '2027-01-01')).toBe('cancelled');
    expect(upcomingClassActivities(1, loadActivities(storage), '2027-01-01')).toEqual([]);
    setActivityCancelled(id, false, storage);
    expect(upcomingClassActivities(1, loadActivities(storage), '2027-01-01')).toHaveLength(1);
  });
});
