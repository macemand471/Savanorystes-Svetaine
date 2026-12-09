// Mokytojo erdvė (mokytojas/index.html): kelios klasės, mokinių valandos, mokyklos veiklų
// valandų tvirtinimas, organizacijų patvirtintų valandų peržiūra, eksportas ir naujos mokyklos veiklos kūrimas (veiklų sąrašas – mokytojas/veiklos.html).
// Puslapį mato tik prisijungęs mokytojas (žr. guardArea faile layout.js).
// Duomenys kol kas pavyzdiniai (src/data/sampleTeacher.js), kol jų nesaugome duomenų bazėje.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { sampleTeacher } from '../data/sampleTeacher.js';
import { countText, t } from './i18n.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  openDialog,
  setupDialog,
  setupPage,
  showFormErrors,
  todayIso,
} from './layout.js';
import { formatDate } from './filter.js';
import {
  addAnnouncement,
  announcementsFor,
  deleteAnnouncement,
  loadAnnouncements,
  validateAnnouncement,
} from './classAnnouncements.js';
import {
  classToCsv,
  downloadCsv,
  generateClassCode,
  hoursBySource,
  progressPercent,
  studentStatus,
} from './progress.js';
import { parseNumber, validateClassEdit, validateNewClass } from './validate.js';
import { setupActivityDialog } from './schoolActivities.js';
import { loadAllClasses, saveClassEdit, saveCreatedClass } from './teacherClasses.js';

const TABS = ['students', 'pending', 'announcements', 'export'];

// Puslapio būsena: kopijos, kad galėtume keisti valandas ir sąrašus.
const classes = loadAllClasses().map((c) => ({
  ...c,
  students: c.students.map((s) => ({ ...s, confirmed: [...s.confirmed] })),
  pending: [...c.pending],
}));
let selectedId = classes[0]?.id;
let activeTab = 'students';

const lang = () => document.documentElement.lang;
// Mokytojo mokykla iš serverio (/api/vartotojas.php). Kol neatėjo – pavyzdinis „[Mokykla]“.
let schoolName = sampleTeacher.school;
const number = (n, language) => n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
const hoursText = (n, language) => `${number(n, language)} ${t('teachers.hoursShort', language)}`;
const selectedClass = () => classes.find((c) => c.id === selectedId);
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
    `${schoolName} · ${sampleTeacher.schoolYear} ${t('tch.schoolYear', language)}`;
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
  document.querySelector('[data-class-desc]').textContent = klass.description;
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
      // Juosta ir skaičius – vidiniame bloke, kad langelis liktų tikru lentelės langeliu
      // (tada visų stulpelių apatinės linijos sutampa).
      const hours = el('td');
      const hoursInner = el('div', 't-hours');
      hours.append(hoursInner);
      const amount = `${number(student.confirmedHours, language)} / ${hoursText(klass.requiredHours, language)}`;
      hoursInner.append(bar, el('span', '', amount));

      const state = el('td');
      state.append(
        el('span', `p-badge p-badge-${status}`, t(`teachers.status.${status}`, language)),
      );
      // Kiek iš visų valandų patvirtino organizacijos (mokytojas jų netvirtina, tik mato).
      const fromOrgs = hoursBySource(student.confirmed).organization;
      hours.append(
        el(
          'span',
          't-hours-from',
          `${t('tch.fromOrgs', language)}: ${hoursText(fromOrgs, language)}`,
        ),
      );

      // Vardas – mygtukas: atidaro langą su visomis mokinio patvirtintomis valandomis.
      const name = el('th');
      name.scope = 'row';
      const open = el('button', 't-student-link', student.name);
      open.type = 'button';
      open.dataset.studentId = String(student.id);
      open.setAttribute('aria-label', `${student.name}: ${t('tch.seeHours', language)}`);
      open.addEventListener('click', () => showStudentHours(student, open));
      name.append(open);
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
  if (confirmed) {
    student.confirmed.push({
      source: 'school',
      activity: item.activity,
      date: item.date,
      hours: item.hours,
    });
    student.confirmedHours += item.hours;
  }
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
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      who.append(
        el('strong', '', student.name),
        el(
          'span',
          '',
          `${item.activity[language] ?? item.activity.lt} · ${formatDate(item.date, language)}`,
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

// ---------- Vieno mokinio valandos ----------

/** Viena patvirtinta veikla: pavadinimas, kas patvirtino (organizacija) ir data, valandos. */
function recordRow(record, language) {
  const row = el('li', 't-record');
  const what = el('div', 't-record-what');
  const details = [formatDate(record.date, language)];
  if (record.organization) {
    details.unshift(record.organization[language] ?? record.organization.lt);
  }
  what.append(
    el('strong', '', record.activity[language] ?? record.activity.lt),
    el('span', 'p-small', details.join(' · ')),
  );
  row.append(what, el('span', 't-pending-hours', hoursText(record.hours, language)));
  return row;
}

/** Vienos grupės (organizacijų arba mokyklos) sąrašas; naujausios veiklos viršuje. */
function renderRecords(list, records, emptyKey, language) {
  if (records.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t(emptyKey, language)));
    return;
  }
  const newestFirst = [...records].sort((a, b) => b.date.localeCompare(a.date));
  list.replaceChildren(...newestFirst.map((record) => recordRow(record, language)));
}

let shownStudent = null;

function renderStudentHours(language) {
  if (!shownStudent) return;
  const klass = selectedClass();
  const records = shownStudent.confirmed;
  const totals = hoursBySource(records);
  document.querySelector('[data-hours-name]').textContent = shownStudent.name;
  document.querySelector('[data-hours-meta]').textContent =
    `${klass.name} · ${number(totals.total, language)} / ${hoursText(klass.requiredHours, language)}`;
  document.querySelector('[data-hours-org-total]').textContent = hoursText(
    totals.organization,
    language,
  );
  document.querySelector('[data-hours-school-total]').textContent = hoursText(
    totals.school,
    language,
  );
  renderRecords(
    document.querySelector('[data-hours-org]'),
    records.filter((r) => r.source === 'organization'),
    'tch.orgHoursEmpty',
    language,
  );
  renderRecords(
    document.querySelector('[data-hours-school]'),
    records.filter((r) => r.source === 'school'),
    'tch.schoolHoursEmpty',
    language,
  );
}

function showStudentHours(student, opener) {
  shownStudent = student;
  renderStudentHours(lang());
  const dialog = document.getElementById('mokinio-valandos');
  // Uždarius langą fokusas grįžta į mokinio vardą (ieškome iš naujo, nes lentelė galėjo persipiešti).
  dialog.addEventListener(
    'close',
    () => {
      shownStudent = null;
      const again = document.querySelector(`[data-student-id="${student.id}"]`);
      (again ?? opener).focus();
    },
    { once: true },
  );
  openDialog(dialog);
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
      description: '',
      students: [],
      pending: [],
    };
    classes.push(klass);
    saveCreatedClass(klass); // kad klasė neišnyktų ir mokinys galėtų prisijungti su kodu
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

// ---------- Skelbimai klasei ----------

/** Pasirinktos klasės skelbimai: data, tekstas ir „Ištrinti“. */
function renderAnnouncements(klass, language) {
  const list = document.querySelector('[data-announcements]');
  const items = announcementsFor(klass.id, loadAnnouncements());
  if (items.length === 0) {
    list.replaceChildren(el('li', 'g-empty', t('tch.announcementsEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const row = el('li', 'm-announcement');
      const date = el('time', 'p-small', formatDate(item.date, language));
      date.dateTime = item.date;
      // Tekstas per textContent (el), todėl HTML žymės skelbime nevykdomos.
      const text = el('p', 'm-announcement-text', item.text);
      const remove = el('button', 'g-link', t('tch.announcementDelete', language));
      remove.type = 'button';
      remove.setAttribute(
        'aria-label',
        `${t('tch.announcementDelete', language)}: ${formatDate(item.date, language)}`,
      );
      remove.addEventListener('click', () => {
        deleteAnnouncement(item.id);
        renderAnnouncements(klass, lang());
        flashStatus(
          document.querySelector('[data-class-status]'),
          t('tch.announcementDeleted', lang()),
        );
        document.querySelector('[data-announce-form] textarea').focus();
      });
      row.append(date, text, remove);
      return row;
    }),
  );
}

function setupAnnouncements() {
  const form = document.querySelector('[data-announce-form]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = lang();
    const errors = validateAnnouncement(form.elements.text.value);
    if (showFormErrors(form, ['text'], errors, language)) {
      form.elements.text.focus();
      return;
    }
    const klass = selectedClass();
    addAnnouncement(klass.id, form.elements.text.value, todayIso());
    form.reset();
    renderAnnouncements(klass, language);
    flashStatus(
      document.querySelector('[data-class-status]'),
      `${t('tch.announcementPosted', language)}: ${klass.name}`,
    );
  });
}

// ---------- Klasės redagavimas ----------

const EDIT_FIELDS = ['className', 'requiredHours', 'description'];

function setupEditClass() {
  const dialog = document.getElementById('redaguoti-klase');
  setupDialog(dialog);
  const form = document.querySelector('[data-edit-class-form]');

  // Atidarant langą laukai užpildomi pasirinktos klasės duomenimis.
  document.querySelector('[data-edit-class]').addEventListener('click', () => {
    const klass = selectedClass();
    form.elements.className.value = klass.name;
    form.elements.requiredHours.value = number(klass.requiredHours, lang());
    form.elements.description.value = klass.description;
    showFormErrors(form, EDIT_FIELDS, {}, lang());
    openDialog(dialog);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = lang();
    const values = Object.fromEntries(new FormData(form));
    const first = showFormErrors(form, EDIT_FIELDS, validateClassEdit(values), language);
    if (first) {
      form.elements[first].focus();
      return;
    }
    const klass = selectedClass();
    klass.name = values.className.trim();
    klass.requiredHours = parseNumber(values.requiredHours);
    klass.description = values.description.trim();
    saveClassEdit(klass.id, {
      name: klass.name,
      requiredHours: klass.requiredHours,
      description: klass.description,
    });
    dialog.close();
    render(language);
    flashStatus(document.querySelector('[data-class-status]'), t('tch.classSaved', language));
    document.querySelector('[data-edit-class]').focus();
  });
}

// ---------- Nauja mokyklos veikla ----------

/** Po sukūrimo: „Veikla sukurta: …“ ir nuoroda į mokyklos veiklų puslapį. */
function showCreated(activity) {
  const language = lang();
  const status = document.querySelector('[data-activity-status]');
  const link = el('a', '', t('tch.seeActivities', language));
  link.href = '/mokytojas/veiklos';
  status.replaceChildren(`${t('tch.activityCreated', language)}: ${activity.title}. `, link);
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
  renderAnnouncements(klass, language);
  renderStudentHours(language);
}

document.querySelector('[data-copy]').addEventListener('click', copyCode);
document.querySelector('[data-export]').addEventListener('click', downloadClass);
setupTabs();
setupNewClass();
setupDialog(document.getElementById('mokinio-valandos'));
setupEditClass();
setupAnnouncements();
setupActivityDialog({
  getClasses: () => classes,
  getLanguage: lang,
  onCreated: (activity) => showCreated(activity),
});
setupPage({ page: 'klases', render });
getCurrentUser().then((user) => {
  if (!user?.schoolName) return;
  schoolName = user.schoolName;
  render(lang());
});
