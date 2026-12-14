// Mokyklos erdvė (mokykla/index.html): skiltyje „Klasės“ – visos mokyklos klasės kortelėmis,
// kaip puslapyje „Mokykloms“: klasė, mokytojas, būsena, juostelė ir „X / Y mokinių įvykdė“.
// Įeina patvirtintų mokytojų klasės ir mokyklos pačios anksčiau sukurtos klasės.
// Filtrai: klasių grupė (5–8 kl., I–II gimn., III–IV gimn.) ir būsena.
// Duomenys – tie patys kaip analitikos: /api/mokykla/analitika.php (tik skaičiai, be mokinių vardų).
// Paspaudus mokytojo klasę, atsiveria jos lentelė skiltyje „Jūsų mokytojai“;
// paspaudus mokyklos klasę – jos suvestinė čia pat (tai daro teacher.js per onOwnClass).
import { t } from './i18n.js';
import { el } from './layout.js';
import { classStatus } from './progress.js';
import { classPercent, filterByStatus, sortClasses, stateFromResponse } from './schoolAnalytics.js';

const GROUPS = ['', '5-8', '1-2', '3-4'];
const STATUSES = ['', 'behind', 'progress', 'good'];

// Skilties būsena: 'loading', 'ready', 'needsMigration', 'notApproved' arba 'error'.
let state = 'loading';
let classes = [];
const filters = { group: '', status: '' };
let onOwnClass = () => {};

/**
 * Klasių grupė pagal pavadinimą: „5a“–„8c“ -> '5-8', „9a“, „10b“, „I a“, „II b“ -> '1-2',
 * „11a“, „12b“, „III a“, „IV b“ -> '3-4'. Neatpažinta (pvz., „Būrelis“) -> '' (matoma tik „Visos“).
 */
export function classGroup(name) {
  const text = String(name).trim().toUpperCase();
  const roman = text.match(/^(IV|III|II|I)(?![IVX])/);
  if (roman) return roman[1] === 'I' || roman[1] === 'II' ? '1-2' : '3-4';
  const grade = Number(text.match(/^(\d{1,2})/)?.[1]);
  if (grade >= 5 && grade <= 8) return '5-8';
  if (grade === 9 || grade === 10) return '1-2';
  if (grade === 11 || grade === 12) return '3-4';
  return '';
}

/** Atrenka klases pagal grupę ir būseną, surikiuoja pagal pavadinimą. */
export function visibleClasses(list, { group = '', status = '' } = {}) {
  const inGroup = group ? list.filter((klass) => classGroup(klass.name) === group) : list;
  return sortClasses(filterByStatus(inGroup, status));
}

// ---------- Piešimas ----------

/** Filtrų mygtukai. Paspaustas mygtukas pažymimas aria-pressed. */
function renderChips(box, values, key, labelKey, language) {
  box.replaceChildren(
    ...values.map((value, index) => {
      const chip = el('button', 'p-chip', t(`${labelKey}.${value || 'all'}`, language));
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(value === filters[key]));
      chip.addEventListener('click', () => {
        filters[key] = value;
        renderSchoolClasses(language);
        // Mygtukai perpiešiami, todėl fokusą grąžiname į paspaustą.
        box.children[index]?.focus();
      });
      return chip;
    }),
  );
}

/** Atidaro mokytojo klasės lentelę skiltyje „Jūsų mokytojai“ (ji yra uždarame <details>). */
function openTeacherClass(event, klass) {
  const table = document.getElementById(`sc-class-${klass.id}`);
  if (!table) return; // dar neįkelta – nuoroda tiesiog nuves į skiltį
  event.preventDefault();
  table.closest('details').open = true;
  table.scrollIntoView({ behavior: 'smooth', block: 'center' });
  table.focus({ preventScroll: true });
}

function createCard(klass, language) {
  const status = classStatus(klass);
  const percent = classPercent(klass);
  const own = klass.owner === null;
  const item = el('li', `s-class s-class-${status} sc-card`);

  // Visa kortelė – nuoroda: mokytojo klasė veda į „Jūsų mokytojai“, mokyklos – į suvestinę žemiau.
  const link = el('a', 'sc-card-link');
  link.href = own ? '#klases' : `#sc-class-${klass.id}`;
  link.addEventListener('click', (event) => {
    if (own) {
      event.preventDefault();
      onOwnClass(klass.id);
    } else {
      openTeacherClass(event, klass);
    }
  });

  const top = el('span', 's-class-top');
  // Klasė be mokinių – ne „Atsilieka“, o tiesiog „Nėra mokinių“.
  const badge =
    klass.students === 0
      ? el('span', 'p-badge p-badge-pending', t('sch.noStudents', language))
      : el('span', `p-badge p-badge-${status}`, t(`schools.status.${status}`, language));
  top.append(el('span', 's-class-name', klass.name), badge);
  const owner = el('span', 's-class-teacher', own ? t('sa.ownClass', language) : klass.owner);

  const bar = el('span', 'p-bar');
  bar.setAttribute('aria-hidden', 'true');
  const fill = el('span');
  fill.style.width = `${percent}%`;
  bar.append(fill);

  const count = el('span', 's-class-count');
  count.append(
    el('strong', '', `${klass.done} / ${klass.students}`),
    ` ${t('schools.classDone', language)}`,
  );

  link.append(top, owner, bar, count);
  item.append(link);
  return item;
}

/** Piešia visą „Visos klasės“ dalį. Kviečiama ir pakeitus kalbą. */
export function renderSchoolClasses(language) {
  const box = document.querySelector('[data-all-classes]');
  if (!box) return;
  const message = document.querySelector('[data-all-classes-message]');
  let key = '';
  if (state === 'loading') key = 'sch.teachersLoading';
  else if (state === 'needsMigration') key = 'sch.teachersNeedsMigration';
  else if (state === 'notApproved') key = 'sch.notApproved';
  else if (state === 'error') key = 'sa.error';
  else if (classes.length === 0) key = 'sch.noClassesText';
  message.textContent = key ? t(key, language) : '';
  message.hidden = !key;

  const hasClasses = state === 'ready' && classes.length > 0;
  document.querySelector('[data-all-classes-filters]').hidden = !hasClasses;
  renderChips(
    document.querySelector('[data-class-groups]'),
    GROUPS,
    'group',
    'schools.group',
    language,
  );
  renderChips(
    document.querySelector('[data-class-statuses]'),
    STATUSES,
    'status',
    'schools.status',
    language,
  );

  const items = hasClasses ? visibleClasses(classes, filters) : [];
  document.querySelector('[data-all-classes-live]').textContent = hasClasses
    ? `${t('schools.shown', language)}: ${items.length}`
    : '';
  if (hasClasses && items.length === 0) {
    const empty = el('li', 's-empty');
    empty.append(el('p', '', t('schools.empty', language)));
    box.replaceChildren(empty);
    return;
  }
  box.replaceChildren(...items.map((klass) => createCard(klass, language)));
}

// ---------- Duomenys ----------

/**
 * Atsisiunčia visas mokyklos klases ir perpiešia. ownClass(id) – ką daryti paspaudus mokyklos
 * pačios klasę (teacher.js ją pasirenka ir parodo suvestinę).
 */
export async function loadSchoolClasses(language, ownClass) {
  if (ownClass) onOwnClass = ownClass;
  try {
    const response = await fetch('/api/mokykla/analitika.php', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    state = stateFromResponse(response.status, data);
    classes = state === 'ready' ? data.classes : [];
  } catch {
    state = 'error';
    classes = [];
  }
  renderSchoolClasses(language);
}
