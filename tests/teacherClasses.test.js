import { describe, expect, it } from 'vitest';
import { loadAllClasses, saveClassEdit, saveCreatedClass } from '../src/js/teacherClasses.js';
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
