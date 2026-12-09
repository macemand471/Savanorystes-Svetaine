// Mokytojo erdvė (mokytojas/index.html): kelios klasės, mokinių valandos, mokyklos veiklų
// valandų tvirtinimas, eksportas ir naujos mokyklos veiklos kūrimas.
// Puslapį mato tik prisijungęs mokytojas (žr. guardArea faile layout.js).
// Duomenys kol kas pavyzdiniai (src/data/sampleTeacher.js), kol jų nesaugome duomenų bazėje.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { sampleTeacher } from '../data/sampleTeacher.js';
import { countText, t } from './i18n.js';
import { el, flashStatus, setupDialog, setupPage, showFormErrors, todayIso } from './layout.js';
import { formatDate } from './filter.js';
import {
  classToCsv,
  downloadCsv,
  generateClassCode,
  progressPercent,
  studentStatus,
} from './progress.js';
import { validateNewClass, validateSchoolActivity, parseNumber } from './validate.js';

const TABS = ['students', 'pending', 'export'];

// Puslapio būsena: kopijos, kad galėtume keisti valandas ir sąrašus.
const classes = sampleTeacher.classes.map((c) => ({
  ...c,
  students: c.students.map((s) => ({ ...s })),
  pending: [...c.pending],
}));
const activities = sampleTeacher.activities.map((a) => ({ ...a }));
let selectedId = classes[0]?.id;
let activeTab = 'students';

const lang = () => document.documentElement.lang;
const number = (n, language) => n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
const hoursText = (n, language) => `${number(n, language)} ${t('teachers.hoursShort', language)}`;
const selectedClass = () => classes.find((c) => c.id === selectedId);
const activityTitle = (id, language) => {
  const activity = activities.find((a) => a.id === id);
  return activity ? (activity.title[language] ?? activity.title.lt) : '';
};

/** Kiek klasės mokinių jau įvykdė normą. */
export function doneCount(klass) {
  return klass.students.filter((s) => s.confirmedHours >= klass.requiredHours).length;
}

/** Visų klasių suvestinė viršuje: klasės, mokiniai, įvykdę normą ir laukiantys prašymai. */
export function teacherTotals(list) {
  return {
    classes: list.length,
    students: list.reduce((sum, c) => sum + c.students.length, 0),
    done: list.reduce((sum, c) => sum + doneCount(c), 0),
    waiting: list.reduce((sum, c) => sum + c.pending.length, 0),
  };
}

// ---------- Viršus ----------

function renderHead(language) {
  document.querySelector('[data-teacher-meta]').textContent =
    `${sampleTeacher.school} · ${sampleTeacher.schoolYear} ${t('tch.schoolYear', language)}`;
  const totals = teacherTotals(classes);
  document.querySelector('[data-waiting-count]').textContent = String(totals.waiting);
  document.querySelector('[data-stat-classes]').textContent = String(totals.classes);
  document.querySelector('[data-stat-students]').textContent = String(totals.students);
  document.querySelector('[data-stat-done]').textContent = String(totals.done);
}

// ---------- Klasių kortelės ----------

function selectClass(id) {
  selectedId = id;
  render(lang());
  document.querySelector(`[data-class-id="${id}"]`)?.focus();
}

function renderClassCards(language) {
  document.querySelector('[data-classes]').replaceChildren(
    ...classes.map((klass) => {
      const item = el('li');
      const card = el('button', 'm-class-card');
      card.type = 'button';
      card.dataset.classId = String(klass.id);
      card.setAttribute('aria-pressed', String(klass.id === selectedId));
      card.addEventListener('click', () => selectClass(klass.id));

      const top = el('span', 'm-class-card-top');
      top.append(el('span', 'm-class-card-name', klass.name));
      if (klass.pending.length > 0) {
        top.append(
          el(
            'span',
            'p-badge p-badge-pending',
            `${klass.pending.length} ${t('tch.classWaiting', language)}`,
          ),
        );
      }
      const done = doneCount(klass);
      const bar = el('span', 'p-bar');
      bar.setAttribute('aria-hidden', 'true');
      const fill = el('span');
      fill.style.width = `${progressPercent(done, klass.students.length)}%`;
      bar.append(fill);

      card.append(
        top,
        el(
          'span',
          'm-class-card-meta',
          countText(klass.students.length, 'teachers.students', language),
        ),
        bar,
        el(
          'span',
          'm-class-card-meta',
          t('tch.classDone', language)
            .replace('{n}', String(done))
            .replace('{m}', String(klass.students.length)),
        ),
      );
      item.append(card);
      return item;
    }),
  );
}

// ---------- Pasirinktos klasės skiltys ----------

function selectTab(name, focus = false) {
  activeTab = name;
  for (const tab of TABS) {
    const button = document.getElementById(`tab-${tab}`);
    const selected = tab === name;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.getElementById(`panel-${tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
}

function setupTabs() {
  for (const tab of TABS) {
    document.getElementById(`tab-${tab}`).addEventListener('click', () => selectTab(tab));
  }
  // Rodyklės kairėn ir dešinėn pereina tarp skilčių (kaip įprasta skirtukams).
  document.querySelector('[role=tablist]').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (TABS.indexOf(activeTab) + step + TABS.length) % TABS.length;
    selectTab(TABS[next], true);
  });
  selectTab(activeTab);
}

function renderClassHead(klass, language) {
  document.querySelector('[data-class-name]').textContent = klass.name;
  document.querySelector('[data-class-year]').textContent =
    `${countText(klass.students.length, 'teachers.students', language)} · ${t('teachers.norm', language)}: ${hoursText(klass.requiredHours, language)}`;
  document.querySelector('[data-class-code]').textContent = klass.joinCode;
}

function renderStudents(klass, language) {
  const tbody = document.querySelector('[data-students]');
  if (klass.students.length === 0) {
    const row = el('tr');
    const cell = el('td', 't-empty', t('teachers.noStudents', language));
    cell.colSpan = 3;
    row.append(cell);
    tbody.replaceChildren(row);
    return;
  }
  tbody.replaceChildren(
    ...klass.students.map((student) => {
      const percent = progressPercent(student.confirmedHours, klass.requiredHours);
      const status = studentStatus(student.confirmedHours, klass.requiredHours);
      const row = el('tr');

      const bar = el('div', 'p-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-label', student.name);
      const fill = el('span');
      fill.style.width = `${percent}%`;
      bar.append(fill);
      const hours = el('td', 't-hours');
      const amount = `${number(student.confirmedHours, language)} / ${hoursText(klass.requiredHours, language)}`;
      hours.append(bar, el('span', '', amount));

      const state = el('td');
      state.append(
        el('span', `p-badge p-badge-${status}`, t(`teachers.status.${status}`, language)),
      );
      const name = el('th', '', student.name);
      name.scope = 'row';
      row.append(name, hours, state);
      return row;
    }),
  );
}

function decide(item, confirmed) {
  const language = lang();
  const klass = selectedClass();
  const student = klass.students.find((s) => s.id === item.studentId);
  klass.pending = klass.pending.filter((p) => p !== item);
  if (confirmed) student.confirmedHours += item.hours;
  const label = confirmed
    ? `${t('teachers.confirmed', language)}: ${student.name} +${hoursText(item.hours, language)}`
    : `${t('teachers.rejected', language)}: ${student.name}`;
  render(language);
  flashStatus(document.querySelector('[data-class-status]'), label);
  // Fokusą perkeliame į kitą eilutę, kad klaviatūros naudotojas nepasimestų.
  const next =
    document.querySelector('[data-pending] button') ?? document.getElementById('tab-pending');
  next.focus();
}

function renderPending(klass, language) {
  const list = document.querySelector('[data-pending]');
  const count = document.querySelector('[data-pending-count]');
  count.textContent = String(klass.pending.length);
  count.hidden = klass.pending.length === 0;

  if (klass.pending.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t('teachers.pendingEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...klass.pending.map((item) => {
      const student = klass.students.find((s) => s.id === item.studentId);
      const activity = activities.find((a) => a.id === item.activityId);
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      who.append(
        el('strong', '', student.name),
        el(
          'span',
          '',
          `${activityTitle(item.activityId, language)} · ${formatDate(activity.date, language)}`,
        ),
      );
      const hours = el('span', 't-pending-hours', `+${hoursText(item.hours, language)}`);
      const actions = el('div', 'p-actions');
      const button = (className, key, confirmed) => {
        const node = el('button', className, t(key, language));
        node.type = 'button';
        node.setAttribute('aria-label', `${t(key, language)}: ${student.name}`);
        node.addEventListener('click', () => decide(item, confirmed), { once: true });
        return node;
      };
      actions.append(
        button('h-btn h-btn-green h-btn-small', 'teachers.confirm', true),
        button('h-btn h-btn-line h-btn-small', 'teachers.reject', false),
      );
      row.append(who, hours, actions);
      return row;
    }),
  );
}

function exportHeaders(language) {
  return [
    t('teachers.student', language),
    t('teachers.exportClass', language),
    t('teachers.hours', language),
    t('teachers.norm', language),
    t('teachers.exportProgress', language),
  ];
}

function renderExport(language) {
  document
    .querySelector('[data-columns]')
    .replaceChildren(...exportHeaders(language).map((name) => el('li', '', name)));
}

function downloadClass() {
  const language = lang();
  const klass = selectedClass();
  downloadCsv(`voluntis-${klass.name}.csv`, classToCsv(klass, exportHeaders(language)));
  flashStatus(document.querySelector('[data-class-status]'), t('teachers.downloaded', language));
}

async function copyCode() {
  const status = document.querySelector('[data-class-status]');
  try {
    await navigator.clipboard.writeText(selectedClass().joinCode);
    flashStatus(status, t('teachers.copied', lang()));
  } catch {
    flashStatus(status, t('teachers.copyFailed', lang()), 6000);
  }
}

// ---------- Mokyklos veiklos ----------

function renderActivities(language) {
  const list = document.querySelector('[data-activity-list]');
  // Artėjančios viršuje, įvykusios apačioje.
  const items = [...activities].sort(
    (a, b) => (a.status === 'past') - (b.status === 'past') || a.date.localeCompare(b.date),
  );
  if (items.length === 0) {
    list.replaceChildren(el('li', 'g-empty', t('tch.empty', language)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const row = el('li', 'g-row');
      const main = el('div', 'g-row-main');
      const names = item.classIds
        .map((id) => classes.find((c) => c.id === id)?.name)
        .filter(Boolean)
        .join(', ');
      main.append(
        el('p', 'g-row-title', item.title[language] ?? item.title.lt),
        el(
          'p',
          'p-small m-row-meta',
          `${formatDate(item.date, language)} · ${hoursText(item.hours, language)} · ${t('tch.forClasses', language)}: ${names}`,
        ),
      );
      const spots = el(
        'p',
        'g-row-spots',
        t('tch.registered', language)
          .replace('{n}', String(item.registered))
          .replace('{m}', String(item.spots)),
      );
      const badge = el(
        'span',
        `p-badge p-badge-${item.status === 'past' ? 'done' : 'progress'}`,
        t(`tch.status.${item.status}`, language),
      );
      row.append(main, spots, badge);
      return row;
    }),
  );
}

/** Klasių varnelės naujos veiklos lange. */
function renderClassChecks() {
  const box = document.querySelector('[data-class-checks]');
  const checked = new Set(
    [...box.querySelectorAll('input:checked')].map((input) => Number(input.value)),
  );
  box.replaceChildren(
    ...classes.map((klass) => {
      const label = el('label', 'm-check');
      const input = el('input');
      input.type = 'checkbox';
      input.name = 'classIds';
      input.value = String(klass.id);
      input.checked = checked.has(klass.id);
      label.append(input, el('span', '', klass.name));
      return label;
    }),
  );
}

function setupNewActivity() {
  const dialog = document.getElementById('nauja-veikla');
  setupDialog(dialog);
  const form = document.querySelector('[data-new-activity]');
  form.elements.date.min = todayIso();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = lang();
    const data = new FormData(form);
    const values = {
      ...Object.fromEntries(data),
      classIds: data.getAll('classIds').map(Number),
    };
    const errors = validateSchoolActivity(values, todayIso());
    const fields = ['title', 'date', 'hours', 'spots', 'classIds'];
    const first = showFormErrors(form, fields, errors, language);
    if (first) {
      (form.elements[first]?.[0] ?? form.elements[first])?.focus();
      return;
    }
    const title = values.title.trim();
    activities.push({
      id: Math.max(0, ...activities.map((a) => a.id)) + 1,
      title: { lt: title, en: title },
      date: values.date,
      hours: parseNumber(values.hours),
      spots: Number(values.spots),
      registered: 0,
      classIds: values.classIds,
      status: 'upcoming',
    });
    form.reset();
    dialog.close();
    render(language);
    flashStatus(
      document.querySelector('[data-activity-status]'),
      `${t('tch.activityCreated', language)}: ${title}`,
      8000,
    );
    document.getElementById('veiklos').focus();
  });
}

// ---------- Nauja klasė ----------

function setupNewClass() {
  const dialog = document.getElementById('nauja-klase');
  setupDialog(dialog);
  const form = document.querySelector('[data-new-class]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = lang();
    const values = { ...Object.fromEntries(new FormData(form)), school: sampleTeacher.school };
    const errors = validateNewClass(values);
    if (showFormErrors(form, ['className'], errors, language)) {
      form.elements.className.focus();
      return;
    }
    const klass = {
      id: Math.max(0, ...classes.map((c) => c.id)) + 1,
      name: values.className.trim(),
      joinCode: generateClassCode(),
      requiredHours: classes[0]?.requiredHours ?? 10,
      students: [],
      pending: [],
    };
    classes.push(klass);
    selectedId = klass.id;
    form.reset();
    dialog.close();
    render(language);
    flashStatus(
      document.querySelector('[data-class-status]'),
      `${t('teachers.created', language)}: ${klass.joinCode}`,
      8000,
    );
    document.querySelector(`[data-class-id="${klass.id}"]`)?.focus();
  });
}

// ---------- Viskas kartu ----------

function render(language) {
  document.title = t('tch.pageTitle', language);
  const klass = selectedClass();
  renderHead(language);
  renderClassCards(language);
  renderClassHead(klass, language);
  renderStudents(klass, language);
  renderPending(klass, language);
  renderExport(language);
  renderActivities(language);
  renderClassChecks();
}

document.querySelector('[data-copy]').addEventListener('click', copyCode);
document.querySelector('[data-export]').addEventListener('click', downloadClass);
setupTabs();
setupNewClass();
setupNewActivity();
setupPage({ page: 'klases', render });
