import { describe, expect, it } from 'vitest';
import {
  fetchTeacherClasses,
  fromServer,
  gradeFromClassName,
  gradeMismatch,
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
  it('pavyzdinių klasių nėra: be sukurtų klasių sąrašas tuščias', () => {
    expect(loadAllClasses(memoryStorage())).toEqual([]);
  });

  it('pakeitimai pritaikomi ir naujai sukurtai klasei', () => {
    const storage = memoryStorage();
    saveCreatedClass({ id: 50, name: '5a', joinCode: 'ABC123', requiredHours: 10 }, storage);
    saveClassEdit(50, { name: '5a', requiredHours: 8, description: '' }, storage);
    expect(loadAllClasses(storage).find((c) => c.id === 50).requiredHours).toBe(8);
  });

  it('be pakeitimų aprašymas tuščias, mokinių ir prašymų nėra', () => {
    const storage = memoryStorage();
    saveCreatedClass({ id: 1, name: '7b', joinCode: 'ABC123', requiredHours: 10 }, storage);
    expect(loadAllClasses(storage)[0]).toMatchObject({
      description: '',
      students: [],
      pending: [],
      requests: [],
    });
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
    const klass = fromServer({
      id: 1,
      name: '7b',
      students: [
        {
          id: 1,
          name: 'Mokinys A',
          confirmed: [
            { source: 'organization', hours: 4 },
            { source: 'organization', hours: 5 },
            { source: 'school', hours: 3 },
          ],
        },
      ],
    });
    const student = klass.students[0];
    expect(hoursBySource(student.confirmed)).toEqual({ organization: 9, school: 3, total: 12 });
    expect(student.confirmedHours).toBe(12);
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

  it('naršyklėje sukurta klasė turi tuščią prašymų sąrašą', () => {
    const storage = memoryStorage();
    saveCreatedClass({ id: 2, name: '8a', joinCode: 'XYZ789', requiredHours: 10 }, storage);
    expect(loadAllClasses(storage)[0].requests).toEqual([]);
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

  it('mokyklai tas pats tekstas – apie laukiančius mokytojus', () => {
    const text = (n, language) => waitingText(n, language, 'sch.waiting');
    expect(text(0, 'lt')).toBe('mokytojų laukia jūsų patvirtinimo');
    expect(text(1, 'lt')).toBe('mokytojas laukia jūsų patvirtinimo');
    expect(text(3, 'lt')).toBe('mokytojai laukia jūsų patvirtinimo');
    expect(text(1, 'en')).toBe('teacher waiting for your confirmation');
  });
});

describe('klasės numeris iš pavadinimo', () => {
  it('atpažįsta skaičius ir gimnazijos klases romėniškais skaičiais', () => {
    expect(gradeFromClassName('7A')).toBe(7);
    expect(gradeFromClassName(' 11 d ')).toBe(11);
    expect(gradeFromClassName('IIIb')).toBe(11);
    expect(gradeFromClassName('IV gimn.')).toBe(12);
    expect(gradeFromClassName('Ia')).toBe(9);
    expect(gradeFromClassName('Savanoriai')).toBe(null);
    expect(gradeFromClassName('2B')).toBe(null);
  });

  it('įspėja tik tada, kai abu skaičiai žinomi ir skiriasi', () => {
    expect(gradeMismatch('7A', 6)).toBe(true);
    expect(gradeMismatch('7A', 7)).toBe(false);
    expect(gradeMismatch('IIa', 10)).toBe(false);
    expect(gradeMismatch('Būrelis', 6)).toBe(false);
    expect(gradeMismatch('7A', null)).toBe(false);
  });
});
