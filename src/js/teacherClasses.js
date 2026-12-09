// Mokytojo klasės: pavyzdinės (src/data/sampleTeacher.js) ir mokytojo naujai sukurtos.
// Kol klasių nesaugome duomenų bazėje, naujos klasės laikomos šioje naršyklėje (localStorage),
// kad neišnyktų perkrovus puslapį ir kad mokinys galėtų prie jų prisijungti su kodu.
import { sampleTeacher } from '../data/sampleTeacher.js';

const STORAGE_KEY = 'voluntis.teacherClasses';

/** Mokytojo sukurtos klasės iš naršyklės arba tuščias sąrašas (jei nieko nėra ar įrašas sugadintas). */
export function loadCreatedClasses(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Įrašo naują klasę (be mokinių – jie prisijungs patys). */
export function saveCreatedClass(klass, storage = globalThis.localStorage) {
  const list = loadCreatedClasses(storage);
  list.push({
    id: klass.id,
    name: klass.name,
    joinCode: klass.joinCode,
    requiredHours: klass.requiredHours,
  });
  storage?.setItem(STORAGE_KEY, JSON.stringify(list));
}

/** Visos klasės: pirmiausia pavyzdinės, po jų – sukurtos. Kiekviena turi students ir pending sąrašus. */
export function loadAllClasses(storage = globalThis.localStorage) {
  const created = loadCreatedClasses(storage).map((c) => ({ ...c, students: [], pending: [] }));
  return [...sampleTeacher.classes, ...created];
}
