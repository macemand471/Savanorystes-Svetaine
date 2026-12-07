// Mokyklų puslapis: mokyklos suvestinė su filtrais, mokytojų kvietimas,
// „Dabar / Su Voluntis“ palyginimas, dažni klausimai ir langas „Prijungti mokyklą“.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/schools.css';
import { sampleSchool } from '../data/sampleSchool.js';
import { t } from './i18n.js';
import {
  el,
  icon,
  flashStatus,
  setupDialog,
  setupFaq,
  setupPage,
  showFormErrors,
} from './layout.js';
import { classStatus, downloadCsv, filterClasses, schoolTotals, toCsv } from './progress.js';
import { isEmail, validateInvite } from './validate.js';

const GROUPS = ['', '5-8', '1-2', '3-4'];
const STATUSES = ['', 'behind', 'good'];
const COMPARE_ROWS = 4;

// Puslapio būsena. Mokytojų sąrašą kopijuojame, kad galėtume pridėti naujų.
const filters = { group: '', status: '' };
const teachers = sampleSchool.teachers.map((teacher) => ({ ...teacher }));

// ---------- Viršutinė kortelė ----------

function renderHeroCard(lang) {
  const totals = schoolTotals(sampleSchool.classes);
  document.querySelector('[data-school-name]').textContent = sampleSchool.name[lang];
  document.querySelector('[data-stat="classes"]').textContent = String(totals.classes);
  document.querySelector('[data-stat="students"]').textContent = String(totals.students);
  document.querySelector('[data-stat="percent"]').textContent = `${totals.percent}%`;
  const bar = document.querySelector('[data-school-bar]');
  bar.setAttribute('aria-valuenow', String(totals.percent));
  bar.setAttribute('aria-label', t('schools.barLabel', lang));
  bar.firstElementChild.style.width = `${totals.percent}%`;
}

// ---------- Klasių suvestinė ----------

/** Filtrų mygtukai. Paspaustas mygtukas pažymimas aria-pressed. */
function renderChips(container, values, current, labelKey, onPick, lang) {
  container.replaceChildren(
    ...values.map((value) => {
      const chip = el('button', 'p-chip', t(`${labelKey}.${value || 'all'}`, lang));
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(value === current));
      chip.dataset.focusKey = `${labelKey}-${value}`;
      chip.addEventListener('click', () => onPick(value));
      return chip;
    }),
  );
}

function createClassCard(klass, lang) {
  const status = classStatus(klass);
  const percent = Math.round((klass.done / klass.students) * 100);
  const card = el('li', `s-class s-class-${status}`);

  const top = el('div', 's-class-top');
  top.append(
    el('h4', 's-class-name', klass.id),
    el('span', `p-badge p-badge-${status}`, t(`schools.status.${status}`, lang)),
  );

  const teacher = el('p', 's-class-teacher');
  teacher.append(
    el('span', 'p-visually-hidden', `${t('schools.teacherOf', lang)}: `),
    klass.teacher,
  );

  const bar = el('div', 'p-bar');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(percent));
  bar.setAttribute('aria-label', `${klass.id}: ${t('schools.classDone', lang)}`);
  const fill = el('span');
  fill.style.width = `${percent}%`;
  bar.append(fill);

  const count = el('p', 's-class-count');
  count.append(
    el('strong', '', `${klass.done} / ${klass.students}`),
    ` ${t('schools.classDone', lang)}`,
  );

  card.append(top, teacher, bar, count);
  return card;
}

function renderClasses(lang) {
  const pick = (key) => (value) => {
    filters[key] = value;
    // Mygtukai perpiešiami, todėl fokusą grąžiname į tą patį mygtuką.
    const focusKey = document.activeElement?.dataset?.focusKey;
    renderClasses(lang);
    if (focusKey) document.querySelector(`[data-focus-key="${focusKey}"]`)?.focus();
  };
  renderChips(
    document.querySelector('[data-groups]'),
    GROUPS,
    filters.group,
    'schools.group',
    pick('group'),
    lang,
  );
  renderChips(
    document.querySelector('[data-statuses]'),
    STATUSES,
    filters.status,
    'schools.status',
    pick('status'),
    lang,
  );

  const list = document.querySelector('[data-classes]');
  const items = filterClasses(sampleSchool.classes, filters);
  document.querySelector('[data-classes-live]').textContent =
    `${t('schools.shown', lang)}: ${items.length}`;

  if (items.length === 0) {
    const empty = el('li', 's-empty');
    const reset = el('button', 'h-btn h-btn-dark h-btn-small', t('schools.showAll', lang));
    reset.type = 'button';
    reset.addEventListener('click', () => {
      filters.group = '';
      filters.status = '';
      renderClasses(lang);
    });
    empty.append(el('p', '', t('schools.empty', lang)), reset);
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...items.map((klass) => createClassCard(klass, lang)));
}

/** Atsisiunčia rodomų klasių ataskaitą CSV formatu. */
function downloadReport() {
  const lang = document.documentElement.lang;
  const items = filterClasses(sampleSchool.classes, filters);
  const rows = [
    [
      'schools.reportClass',
      'schools.reportTeacher',
      'schools.reportStudents',
      'schools.reportDone',
      'schools.reportStatus',
    ].map((key) => t(key, lang)),
    ...items.map((c) => [
      c.id,
      c.teacher,
      c.students,
      c.done,
      t(`schools.status.${classStatus(c)}`, lang),
    ]),
  ];
  downloadCsv(`${t('schools.reportFile', lang)}.csv`, toCsv(rows));
  flashStatus(document.querySelector('[data-report-status]'), t('schools.reportReady', lang));
}

// ---------- Mokytojai ----------

function fillClassSelect(lang) {
  const select = document.querySelector('[data-invite] select[name=classId]');
  const value = select.value;
  const first = select.options[0];
  first.textContent = t('schools.pickClass', lang);
  select.replaceChildren(first, ...sampleSchool.classes.map((c) => new Option(c.id, c.id)));
  select.value = value;
}

function renderTeachers(lang) {
  const list = document.querySelector('[data-teachers]');
  list.replaceChildren(
    ...teachers.map((teacher) => {
      const row = el('li', 's-teacher');
      const who = el('div', 's-teacher-who');
      who.append(el('strong', '', teacher.name || teacher.email), el('span', '', teacher.email));
      const side = el('div', 's-teacher-side');
      side.append(
        el('span', 's-teacher-class', teacher.classId),
        el(
          'span',
          `p-badge p-badge-${teacher.status}`,
          t(`schools.teacherStatus.${teacher.status}`, lang),
        ),
      );
      if (teacher.status === 'invited') {
        const resend = el('button', 'h-btn h-btn-line h-btn-small', t('schools.resend', lang));
        resend.type = 'button';
        resend.setAttribute('aria-label', `${t('schools.resend', lang)}: ${teacher.email}`);
        resend.addEventListener('click', () => {
          resend.disabled = true; // apsauga nuo kelių paspaudimų iš eilės
          resend.prepend(icon('check'));
          flashStatus(
            document.querySelector('[data-invite-status]'),
            `${t('schools.resent', lang)}: ${teacher.email}. ${t('demo.local', lang)}`,
          );
          setTimeout(() => renderTeachers(document.documentElement.lang), 2500);
        });
        side.append(resend);
      }
      row.append(who, side);
      return row;
    }),
  );
}

function setupInvite() {
  const form = document.querySelector('[data-invite]');
  const status = document.querySelector('[data-invite-status]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const lang = document.documentElement.lang;
    const values = Object.fromEntries(new FormData(form));
    const taken = teachers.map((teacher) => teacher.email.toLowerCase());
    const errors = validateInvite(values, taken);
    const first = showFormErrors(form, ['email', 'classId'], errors, lang);
    status.textContent = '';
    if (first) {
      form.elements[first].focus();
      return;
    }
    const email = values.email.trim();
    teachers.unshift({ name: '', email, classId: values.classId, status: 'invited' });
    renderTeachers(lang);
    form.reset();
    flashStatus(status, `${t('schools.invited', lang)}: ${email}. ${t('demo.local', lang)}`, 7000);
  });
}

// ---------- Palyginimas ----------

function renderCompare(lang) {
  for (const side of ['now', 'with']) {
    const list = document.querySelector(`[data-compare="${side}"]`);
    const items = [];
    for (let i = 1; i <= COMPARE_ROWS; i++) {
      const li = el('li');
      li.append(
        icon(side === 'now' ? 'cross' : 'check'),
        el('span', '', t(`schools.${side}${i}`, lang)),
      );
      items.push(li);
    }
    list.replaceChildren(...items);
  }
}

// ---------- Langas „Prijungti mokyklą“ ----------

function setupJoin() {
  const dialog = document.getElementById('prijungti');
  setupDialog(dialog);
  const form = document.querySelector('[data-join]');
  const status = document.querySelector('[data-join-status]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const lang = document.documentElement.lang;
    const values = Object.fromEntries(new FormData(form));
    const errors = {};
    if (!values.school.trim()) errors.school = 'schools.errorSchool';
    if (!values.person.trim()) errors.person = 'schools.errorPerson';
    if (!isEmail(values.email)) errors.email = 'form.errorEmail';
    const first = showFormErrors(form, ['school', 'person', 'email'], errors, lang);
    status.textContent = '';
    if (first) {
      form.elements[first].focus();
      return;
    }
    // Serverio dar nėra, todėl niekur nesiunčiame ir sąžiningai tai parašome.
    status.textContent = t('form.sent', lang);
    form.reset();
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'schools.faq', 5);

function render(lang) {
  document.title = t('schools.pageTitle', lang);
  document.querySelector('[data-school-year]').textContent = sampleSchool.schoolYear;
  renderHeroCard(lang);
  renderClasses(lang);
  fillClassSelect(lang);
  renderTeachers(lang);
  renderCompare(lang);
  renderFaq(lang);
}

document.querySelector('[data-report]').addEventListener('click', downloadReport);
setupInvite();
setupJoin();
setupPage({ page: 'mokykloms', render });
