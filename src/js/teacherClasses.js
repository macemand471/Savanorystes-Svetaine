// Mokytojo klasės: iš duomenų bazės arba, kol serveris nepasiruošęs, sukurtos šioje naršyklėje.
// Naršyklėje naujos klasės laikomos localStorage, kad neišnyktų perkrovus puslapį.
// Pavyzdinių klasių nebėra: naujas mokytojas mato tuščią sąrašą ir kvietimą sukurti klasę.
import { countText } from './i18n.js';
import { hoursBySource } from './progress.js';
import { browserStorage } from './storage.js';

const STORAGE_KEY = 'voluntis.teacherClasses';
// Mokytojo pakeitimai klasėms (pavadinimas, norma, aprašymas): { [klasės id]: { ... } }.
const EDITS_KEY = 'voluntis.teacherClassEdits';

/** Visi išsaugoti klasių pakeitimai arba tuščias objektas. */
export function loadClassEdits(storage = browserStorage()) {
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
  storage = browserStorage(),
) {
  const edits = loadClassEdits(storage);
  edits[id] = { name, requiredHours, description };
  storage?.setItem(EDITS_KEY, JSON.stringify(edits));
}

/** Mokytojo sukurtos klasės iš naršyklės arba tuščias sąrašas (jei nieko nėra ar įrašas sugadintas). */
export function loadCreatedClasses(storage = browserStorage()) {
  try {
    const list = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/** Įrašo naują klasę (be mokinių – jie prisijungs patys). */
export function saveCreatedClass(klass, storage = browserStorage()) {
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
 * Visos šioje naršyklėje sukurtos klasės su mokytojo pakeitimais (be pavyzdinių).
 * Kiekviena turi tuščius students, pending ir requests sąrašus ir description (gali būti tuščias):
 * mokiniai prisijungia tik prie duomenų bazėje saugomų klasių.
 */
export function loadAllClasses(storage = browserStorage()) {
  const edits = loadClassEdits(storage);
  return loadCreatedClasses(storage).map((c) => ({
    description: '',
    ...c,
    ...edits[c.id],
    students: [],
    pending: [],
    requests: [],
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
 * jei migracija dar nepaleista ar serveris nepasiekiamas (tada rodome tik naršyklėje sukurtas).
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
 * Serverio klasė -> tokia pati forma kaip naršyklėje sukurtos. pending – mokyklos veiklų valandos,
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
 * Mokykla tą patį naudoja laukiantiems mokytojams (baseKey „sch.waiting“).
 */
export function waitingText(n, language, baseKey = 'tch.waiting') {
  return countText(n, baseKey, language).replace(/^\S+ /, '');
}

// Gimnazijos klasės romėniškais skaičiais: I gimn. = 9 klasė ... IV gimn. = 12 klasė.
const GYMNASIUM_GRADES = { I: 9, II: 10, III: 11, IV: 12 };

/**
 * Klasės numeris (5–12) iš klasės pavadinimo, kurį įrašė mokytojas: „7A“ -> 7, „11 d“ -> 11,
 * „IIIb“ ar „III gimn.“ -> 11. Jei numerio atpažinti nepavyksta (pvz. „Savanoriai“) – null.
 */
export function gradeFromClassName(name) {
  const text = String(name ?? '').trim();
  const digits = text.match(/^(\d{1,2})(?!\d)/);
  if (digits) {
    const grade = Number(digits[1]);
    return grade >= 5 && grade <= 12 ? grade : null;
  }
  // Romėniškas skaičius pradžioje, po jo – ne kita romėniška raidė (kad „IVa“ nebūtų „I“).
  const roman = text.match(/^(IV|III|II|I)(?![IVX])/i);
  return roman ? GYMNASIUM_GRADES[roman[1].toUpperCase()] : null;
}

/**
 * Ar mokinio nurodyta klasė (grade, 5–12) nesutampa su klase, prie kurios jis jungiasi.
 * Jei vieno iš jų nežinome – nesakome, kad nesutampa.
 */
export function gradeMismatch(className, grade) {
  const classGrade = gradeFromClassName(className);
  return classGrade !== null && Number(grade) > 0 && classGrade !== Number(grade);
}
