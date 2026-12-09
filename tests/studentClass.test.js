import { describe, expect, it } from 'vitest';
import {
  findClassByCode,
  loadJoinedClassId,
  normalizeCode,
  saveJoinedClassId,
  upcomingClassActivities,
} from '../src/js/studentClass.js';
import { loadAllClasses, saveCreatedClass } from '../src/js/teacherClasses.js';

// Paprasta atminties „saugykla“ vietoj localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

const classes = [
  { id: 1, name: '7b', joinCode: 'K7B4QX' },
  { id: 2, name: '8a', joinCode: 'M8A2RT' },
];

describe('mokinio prisijungimas prie klasės', () => {
  it('kodą sutvarko: didžiosios raidės, be tarpų ir brūkšnelių', () => {
    expect(normalizeCode(' k7b 4q-x ')).toBe('K7B4QX');
  });

  it('randa klasę pagal kodą, net jei įvestas mažosiomis raidėmis', () => {
    expect(findClassByCode('m8a2rt', classes)).toEqual({ klass: classes[1] });
  });

  it('praneša apie tuščią, netinkamą ir nerastą kodą', () => {
    expect(findClassByCode('  ', classes).error).toBe('join.error.empty');
    expect(findClassByCode('K7B4', classes).error).toBe('join.error.format');
    expect(findClassByCode('K7B4Q0', classes).error).toBe('join.error.format');
    expect(findClassByCode('ZZZZZZ', classes).error).toBe('join.error.notFound');
  });

  it('įsimena klasę, prie kurios prisijungė', () => {
    const storage = memoryStorage();
    expect(loadJoinedClassId(storage)).toBeNull();
    saveJoinedClassId(2, storage);
    expect(loadJoinedClassId(storage)).toBe(2);
  });

  it('rodo tik būsimas tos klasės veiklas, artimiausias pirmas', () => {
    const activities = [
      { id: 1, title: 'Praėjusi', date: '2026-12-01', classIds: [1] },
      { id: 2, title: 'Vėlesnė', date: '2027-02-10', classIds: [1, 2] },
      { id: 3, title: 'Kitai klasei', date: '2027-01-05', classIds: [2] },
      { id: 4, title: 'Artimiausia', date: '2026-12-15', classIds: [1] },
    ];
    const titles = upcomingClassActivities(1, activities, '2026-12-09').map((a) => a.title);
    expect(titles).toEqual(['Artimiausia', 'Vėlesnė']);
  });

  it('mokytojo sukurta klasė išsaugoma ir prie jos galima prisijungti', () => {
    const storage = memoryStorage();
    saveCreatedClass({ id: 9, name: '6c', joinCode: 'P6C9WX', requiredHours: 10 }, storage);
    const all = loadAllClasses(storage);
    expect(findClassByCode('p6c9wx', all).klass.name).toBe('6c');
  });
});
