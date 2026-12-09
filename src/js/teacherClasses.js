// Mokytojo klasės: pavyzdinės (src/data/sampleTeacher.js) ir mokytojo naujai sukurtos.
// Kol klasių nesaugome duomenų bazėje, naujos klasės laikomos šioje naršyklėje (localStorage),
// kad neišnyktų perkrovus puslapį ir kad mokinys galėtų prie jų prisijungti su kodu.
import { sampleTeacher } from '../data/sampleTeacher.js';
import { hoursBySource } from './progress.js';

const STORAGE_KEY = 'voluntis.teacherClasses';
// Mokytojo pakeitimai klasėms (pavadinimas, norma, aprašymas): { [klasės id]: { ... } }.
// Atskirai, kad galėtume redaguoti ir pavyzdines klases, kurių nėra STORAGE_KEY sąraše.
const EDITS_KEY = 'voluntis.teacherClassEdits';

/** Visi išsaugoti klasių pakeitimai arba tuščias objektas. */
export function loadClassEdits(storage = globalThis.localStorage) {
  try {
    const edits = JSON.parse(storage?.getItem(EDITS_KEY) ?? '{}');
    return edits && typeof edits === 'object' && !Array.isArray(edits) ? edits : {};
  } catch {
    return {};
  }
}

/** Įrašo vienos klasės pakeitimus: { name, requiredHours, description }. */
export function saveClassEdit(
  id,
  { name, requiredHours, description },
  storage = globalThis.localStorage,
) {
  const edits = loadClassEdits(storage);
  edits[id] = { name, requiredHours, description };
  storage?.setItem(EDITS_KEY, JSON.stringify(edits));
}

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

/**
 * Visos klasės: pirmiausia pavyzdinės, po jų – sukurtos, su mokytojo pakeitimais.
 * Kiekviena turi students ir pending sąrašus ir description (gali būti tuščias).
 * Kiekvienas mokinys turi confirmed (patvirtintų valandų sąrašą) ir confirmedHours (jų suma).
 */
export function loadAllClasses(storage = globalThis.localStorage) {
  const created = loadCreatedClasses(storage).map((c) => ({ ...c, students: [], pending: [] }));
  const edits = loadClassEdits(storage);
  return [...sampleTeacher.classes, ...created].map((c) => ({
    description: '',
    ...c,
    ...edits[c.id],
    students: c.students.map(withTotal),
  }));
}

/** Mokinys su patvirtintų valandų suma (organizacijų ir mokyklos veiklų kartu). */
function withTotal(student) {
  const confirmed = student.confirmed ?? [];
  return { ...student, confirmed, confirmedHours: hoursBySource(confirmed).total };
}
