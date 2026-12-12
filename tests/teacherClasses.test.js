import { describe, expect, it } from 'vitest';
import {
  fetchTeacherClasses,
  fromServer,
  joinLink,
  loadAllClasses,
  saveClassEdit,
  saveCreatedClass,
  studentFromRequest,
  waitingText,
} from '../src/js/teacherClasses.js';
import { hoursBySource } from '../src/js/progress.js';
import { validateClassEdit } from '../src/js/validate.js';

// Paprasta atminties „saugykla“ vietoj localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

describe('klasės redagavimas', () => {
  it('pakeitimai pritaikomi pavyzdinei klasei', () => {
    const storage = memoryStorage();
    saveClassEdit(1, { name: '7c', requiredHours: 12.5, description: 'Labas' }, storage);
    const klass = loadAllClasses(storage).find((c) => c.id === 1);
    expect(klass).toMatchObject({ name: '7c', requiredHours: 12.5, description: 'Labas' });
    expect(klass.students.length).toBeGreaterThan(0); // mokiniai lieka
  });

  it('pakeitimai pritaikomi ir naujai sukurtai klasei', () => {
    const storage = memoryStorage();
    saveCreatedClass({ id: 50, name: '5a', joinCode: 'ABC123', requiredHours: 10 }, storage);
    saveClassEdit(50, { name: '5a', requiredHours: 8, description: '' }, storage);
    expect(loadAllClasses(storage).find((c) => c.id === 50).requiredHours).toBe(8);
  });

  it('be pakeitimų aprašymas tuščias', () => {
    expect(loadAllClasses(memoryStorage())[0].description).toBe('');
  });

  it('tikrina pavadinimą, normą ir aprašymo ilgį', () => {
    expect(validateClassEdit({ className: '7b', requiredHours: '10,5', description: '' })).toEqual(
      {},
    );
    expect(
      validateClassEdit({ className: '', requiredHours: '0', description: 'x'.repeat(301) }),
    ).toEqual({
      className: 'teachers.errorClass',
      requiredHours: 'tch.errorNorm',
      description: 'tch.errorClassDescription',
    });
    expect(validateClassEdit({ className: '7b', requiredHours: '10,3' }).requiredHours).toBe(
      'tch.errorNorm',
    );
  });
});

describe('organizacijų patvirtintos valandos mokytojo erdvėje', () => {
  it('mokinio valandų suma = organizacijų + mokyklos veiklų valandos', () => {
    const klass = loadAllClasses(memoryStorage()).find((c) => c.id === 1);
    const student = klass.students.find((s) => s.name === 'Mokinys A');
    expect(hoursBySource(student.confirmed)).toEqual({ organization: 9, school: 3, total: 12 });
    expect(student.confirmedHours).toBe(12);
  });

  it('kiekviena organizacijos patvirtinta veikla turi organizaciją, pavadinimą ir datą', () => {
    const records = loadAllClasses(memoryStorage())
      .flatMap((c) => c.students)
      .flatMap((s) => s.confirmed)
      .filter((r) => r.source === 'organization');
    expect(records.length).toBeGreaterThan(0);
    for (const record of records) {
      expect(record.organization.lt).toBeTruthy();
      expect(record.activity.lt).toBeTruthy();
      expect(record.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('naujos klasės mokiniai be valandų nesulūžta', () => {
    expect(hoursBySource([])).toEqual({ organization: 0, school: 0, total: 0 });
    expect(hoursBySource()).toEqual({ organization: 0, school: 0, total: 0 });
  });
});

describe('klasės iš duomenų bazės', () => {
  it('serverio klasė gauna valandų sumą ir tuščią prašymų sąrašą', () => {
    const klass = fromServer({
      id: 4,
      name: '7b',
      joinCode: 'K7B4QX',
      requiredHours: 10,
      description: '',
      students: [
        { id: 8, name: 'Ona Onaitė', confirmed: [{ source: 'organization', hours: 2.5 }] },
      ],
    });
    expect(klass.pending).toEqual([]);
    expect(klass.students[0].confirmedHours).toBe(2.5);
  });

  it('QR nuoroda veda į mokinio erdvę su kodu', () => {
    expect(joinLink('K7B4QX', 'https://voluntis.lt')).toBe(
      'https://voluntis.lt/mokinys?kodas=K7B4QX',
    );
  });

  it('jei serveris dar nepasiruošęs – { ready: false }', async () => {
    const notReady = async () => ({ ok: false, json: async () => ({}) });
    expect(await fetchTeacherClasses(notReady)).toEqual({ ready: false });
    const ready = async () => ({ ok: true, json: async () => ({ ok: true, classes: [] }) });
    expect(await fetchTeacherClasses(ready)).toEqual({ ready: true, classes: [] });
  });
});

describe('mokinių prašymai prisijungti prie klasės', () => {
  it('serverio klasė be prašymų gauna tuščią sąrašą, su prašymais – juos', () => {
    expect(fromServer({ id: 1, name: '7b' }).requests).toEqual([]);
    const request = { id: 9, name: 'Mokinys S', grade: 7, birthYear: 2013, consent: 'ok' };
    expect(fromServer({ id: 1, name: '7b', requests: [request] }).requests).toEqual([request]);
  });

  it('priimtas mokinys tampa klasės mokiniu be valandų', () => {
    const student = studentFromRequest({
      id: 9,
      name: 'Mokinys S',
      grade: 7,
      birthYear: 2013,
      consent: 'pending',
      requestedAt: '2026-12-08',
    });
    expect(student).toEqual({
      id: 9,
      name: 'Mokinys S',
      grade: 7,
      birthYear: 2013,
      consent: 'pending',
      confirmed: [],
      confirmedHours: 0,
    });
  });

  it('pavyzdinės klasės turi prašymų sąrašą', () => {
    for (const klass of loadAllClasses(memoryStorage())) {
      expect(Array.isArray(klass.requests)).toBe(true);
    }
  });
});

describe('laukiančių valandų prašymų tekstas', () => {
  it('linksnis keičiasi pagal skaičių', () => {
    expect(waitingText(0, 'lt')).toBe('valandų prašymų laukia jūsų');
    expect(waitingText(1, 'lt')).toBe('valandų prašymas laukia jūsų');
    expect(waitingText(4, 'lt')).toBe('valandų prašymai laukia jūsų');
    expect(waitingText(12, 'lt')).toBe('valandų prašymų laukia jūsų');
    expect(waitingText(21, 'lt')).toBe('valandų prašymas laukia jūsų');
    expect(waitingText(1, 'en')).toBe('hour request waiting for you');
    expect(waitingText(5, 'en')).toBe('hour requests waiting for you');
  });
});
