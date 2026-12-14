// Mokyklos erdvė: analitika (mokykla/analitika.html).
//
// Administracija mato visų mokyklos klasių situaciją: kiek mokinių jau įvykdė valandų normą,
// kiek dar renka, kiek nepradėjo ir kiek iš viso patvirtintų socialinės-pilietinės veiklos valandų.
// Įeina mokyklos sukurtos klasės ir patvirtintų mokytojų klasės. Tik skaičiai, be mokinių vardų.
// Duomenys – iš /api/mokykla/analitika.php (serveris tikrina, kad tai patvirtinta mokykla).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/schools.css';
import '../styles/teacher.css';
import '../styles/schoolAnalytics.css';
import { t } from './i18n.js';
import { el, setupPage } from './layout.js';
import { CLASS_STATUS_LIMITS, classStatus } from './progress.js';

const STATUSES = ['', 'behind', 'progress', 'good'];

// Puslapio būsena: 'loading', 'ready', 'needsMigration', 'notApproved' arba 'error'.
let state = 'loading';
let classes = [];
let statusFilter = '';

// ---------- Skaičiavimai (be DOM, kad būtų lengva testuoti) ----------

/** Visos mokyklos suvestinė iš klasių skaičių. */
export function analyticsTotals(list) {
  const sum = (key) => list.reduce((total, klass) => total + klass[key], 0);
  const students = sum('students');
  const hours = sum('hours');
  return {
    classes: list.length,
    students,
    done: sum('done'),
    inProgress: sum('inProgress'),
    notStarted: sum('notStarted'),
    hours,
    // Vidutiniškai vienam mokiniui, suapvalinta iki dešimtųjų.
    average: students > 0 ? Math.round((hours / students) * 10) / 10 : 0,
    percent: students > 0 ? Math.round((sum('done') / students) * 100) : 0,
  };
}

/** Kokia dalis klasės mokinių įvykdė normą, procentais (tuščia klasė – 0). */
export function classPercent(klass) {
  return klass.students > 0 ? Math.round((klass.done / klass.students) * 100) : 0;
}

/** Klasės surikiuotos pagal pavadinimą: 5a, 6b, 10a (skaičiai lyginami kaip skaičiai). */
export function sortClasses(list) {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, 'lt', { numeric: true, sensitivity: 'base' }),
  );
}

/** Atrenka klases pagal būseną ('behind', 'progress', 'good'). Tuščias filtras nieko neatmeta. */
export function filterByStatus(list, status) {
  return status ? list.filter((klass) => classStatus(klass) === status) : list;
}

/** Atsakymas iš serverio -> puslapio būsena. */
export function stateFromResponse(status, data) {
  if (status === 200 && Array.isArray(data?.classes)) return 'ready';
  if (status === 409) return 'needsMigration';
  if (status === 403 && data?.error === 'sch.notApproved') return 'notApproved';
  return 'error';
}

const number = (n, language) => n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
const fill = (text, values) =>
  Object.entries(values).reduce((out, [key, value]) => out.replaceAll(`{${key}}`, value), text);

// ---------- Piešimas ----------

function renderTotals(language) {
  const totals = analyticsTotals(classes);
  const set = (name, value) => {
    document.querySelector(`[data-stat="${name}"]`).textContent = value;
  };
  set('classes', number(totals.classes, language));
  set('students', number(totals.students, language));
  set('percent', `${totals.percent}%`);
  set('hours', number(totals.hours, language));
  set('average', number(totals.average, language));

  const bar = document.querySelector('[data-school-bar]');
  bar.setAttribute('aria-valuenow', String(totals.percent));
  bar.setAttribute('aria-label', t('sa.barLabel', language));
  bar.firstElementChild.style.width = `${totals.percent}%`;

  // Mokinių pasiskirstymas: įvykdė / renka / nepradėjo (juosta iš trijų dalių ir paaiškinimas).
  const parts = [
    ['done', totals.done],
    ['inProgress', totals.inProgress],
    ['notStarted', totals.notStarted],
  ];
  const split = document.querySelector('[data-split-bar]');
  split.replaceChildren(
    ...parts.map(([key, count]) => {
      const part = el('span', `sa-split-${key}`);
      part.style.flexGrow = String(count);
      return part;
    }),
  );
  split.hidden = totals.students === 0;
  document.querySelector('[data-split-legend]').replaceChildren(
    ...parts.map(([key, count]) => {
      const item = el('li', `sa-legend-${key}`);
      item.append(el('strong', '', number(count, language)), ` ${t(`sa.${key}`, language)}`);
      return item;
    }),
  );
}

function createClassCard(klass, language) {
  const status = classStatus(klass);
  const percent = classPercent(klass);
  const card = el('li', `s-class s-class-${status}`);

  const top = el('div', 's-class-top');
  top.append(
    el('h3', 's-class-name', klass.name),
    el('span', `p-badge p-badge-${status}`, t(`schools.status.${status}`, language)),
  );

  const owner = el('p', 's-class-teacher', klass.owner ?? t('sa.ownClass', language));

  const bar = el('div', 'p-bar');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(percent));
  bar.setAttribute('aria-label', `${klass.name}: ${t('schools.classDone', language)}`);
  const barFill = el('span');
  barFill.style.width = `${percent}%`;
  bar.append(barFill);

  const count = el('p', 's-class-count');
  count.append(
    el('strong', '', `${klass.done} / ${klass.students}`),
    ` ${t('schools.classDone', language)}`,
  );

  const average = klass.students > 0 ? Math.round((klass.hours / klass.students) * 10) / 10 : 0;
  const details = el(
    'p',
    's-class-count',
    fill(t('sa.classHours', language), {
      hours: number(klass.hours, language),
      average: number(average, language),
      norm: number(klass.requiredHours, language),
    }),
  );
  const notStarted = el(
    'p',
    's-class-count',
    fill(t('sa.classNotStarted', language), { count: klass.notStarted }),
  );

  card.append(top, owner, bar, count, details, notStarted);
  return card;
}

function renderFilters(language) {
  const box = document.querySelector('[data-statuses]');
  box.replaceChildren(
    ...STATUSES.map((value) => {
      const chip = el('button', 'p-chip', t(`schools.status.${value || 'all'}`, language));
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(value === statusFilter));
      chip.addEventListener('click', () => {
        statusFilter = value;
        render(language);
        // Mygtukai perpiešiami, todėl fokusą grąžiname į paspaustą.
        box.children[STATUSES.indexOf(value)]?.focus();
      });
      return chip;
    }),
  );
}

function renderClasses(language) {
  const list = document.querySelector('[data-classes]');
  const items = sortClasses(filterByStatus(classes, statusFilter));
  document.querySelector('[data-classes-live]').textContent =
    `${t('schools.shown', language)}: ${items.length}`;
  if (items.length === 0 && classes.length > 0) {
    const empty = el('li', 's-empty');
    empty.append(el('p', '', t('schools.empty', language)));
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...items.map((klass) => createClassCard(klass, language)));
}

function render(language) {
  document.title = t('sa.pageTitle', language);
  const message = document.querySelector('[data-analytics-message]');
  let key = '';
  if (state === 'loading') key = 'sch.teachersLoading';
  else if (state === 'needsMigration') key = 'sch.teachersNeedsMigration';
  else if (state === 'notApproved') key = 'sch.notApproved';
  else if (state === 'error') key = 'sa.error';
  else if (classes.length === 0) key = 'sa.empty';
  message.textContent = key ? t(key, language) : '';
  message.hidden = !key;

  const hasData = state === 'ready' && classes.length > 0;
  document.querySelector('[data-analytics-body]').hidden = !hasData;
  // Ribos imamos iš progress.js, kad tekstas nesiskirtų nuo skaičiavimo.
  document.querySelector('[data-classes-text]').textContent = fill(t('sa.classesText', language), {
    good: Math.round(CLASS_STATUS_LIMITS.good * 100),
    progress: Math.round(CLASS_STATUS_LIMITS.progress * 100),
  });
  renderTotals(language);
  renderFilters(language);
  renderClasses(language);
}

// ---------- Duomenys ----------

async function load() {
  try {
    const response = await fetch('/api/mokykla/analitika.php', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    state = stateFromResponse(response.status, data);
    classes = state === 'ready' ? data.classes : [];
  } catch {
    state = 'error';
    classes = [];
  }
  render(document.documentElement.lang);
}

// Tik naršyklėje (ne testuose): puslapyje yra [data-analytics-body].
if (document.querySelector('[data-analytics-body]')) {
  setupPage({ page: 'analitika', render });
  load();
}
