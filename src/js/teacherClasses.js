// Mokytojo klasės: pavyzdinės (src/data/sampleTeacher.js) ir mokytojo naujai sukurtos.
// Kol klasių nesaugome duomenų bazėje, naujos klasės laikomos šioje naršyklėje (localStorage),
// kad neišnyktų perkrovus puslapį ir kad mokinys galėtų prie jų prisijungti su kodu.
import { sampleTeacher } from '../data/sampleTeacher.js';
import { countText } from './i18n.js';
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
  const created = loadCreatedClasses(storage).map((c) => ({
    ...c,
    students: [],
    pending: [],
    requests: [],
  }));
  const edits = loadClassEdits(storage);
  return [...sampleTeacher.classes, ...created].map((c) => ({
    description: '',
    ...c,
    ...edits[c.id],
    students: c.students.map(withTotal),
    requests: c.requests ?? [],
  }));
}

/** Mokinys su patvirtintų valandų suma (organizacijų ir mokyklos veiklų kartu). */
function withTotal(student) {
  const confirmed = student.confirmed ?? [];
  return { ...student, confirmed, confirmedHours: hoursBySource(confirmed).total };
}

// ---------- Klasės duomenų bazėje (migracija 010) ----------

/**
 * Mokytojo klasės iš serverio. Grąžina { ready: true, classes } arba { ready: false },
 * jei migracija dar nepaleista ar serveris nepasiekiamas (tada rodome pavyzdines klases).
 */
export async function fetchTeacherClasses(fetcher = globalThis.fetch) {
  try {
    const response = await fetcher('/api/mokytojas/klases.php', { credentials: 'same-origin' });
    if (!response.ok) return { ready: false };
    const data = await response.json();
    if (!Array.isArray(data.classes)) return { ready: false };
    return { ready: true, classes: data.classes.map(fromServer) };
  } catch {
    return { ready: false };
  }
}

/**
 * Serverio klasė -> tokia pati forma kaip pavyzdinės. pending – mokyklos veiklų valandos,
 * laukiančios mokytojo patvirtinimo (be migracijos 011 – tuščias sąrašas).
 * requests – mokinių prašymai prisijungti prie klasės (be migracijos 012 – tuščias sąrašas).
 */
export function fromServer(klass) {
  const students = (klass.students ?? []).map(withTotal);
  return {
    description: '',
    ...klass,
    students,
    pending: klass.pending ?? [],
    requests: klass.requests ?? [],
  };
}

/** Prašymą pateikęs mokinys, kai mokytojas jį priima: klasėje, bet dar be valandų. */
export function studentFromRequest(request) {
  const { id, name, grade, birthYear, consent, parentEmail } = request;
  return withTotal({ id, name, grade, birthYear, consent, parentEmail, confirmed: [] });
}

/** Nuoroda, kurią atidaro QR kodas: mokinio erdvė su jau įrašytu klasės kodu. */
export function joinLink(code, origin = globalThis.location?.origin ?? 'https://voluntis.lt') {
  return `${origin}/mokinys?kodas=${encodeURIComponent(code)}`;
}

/**
 * Tekstas po laukiančių valandų prašymų skaičiumi, tinkamu linksniu (be paties skaičiaus):
 * 1 – „valandų prašymas laukia jūsų“, 4 – „prašymai laukia“, 12 – „prašymų laukia“.
 */
export function waitingText(n, language) {
  return countText(n, 'tch.waiting', language).replace(/^\S+ /, '');
}
