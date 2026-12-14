// Mokyklų puslapis: mokyklos suvestinė su filtrais, mokytojų kvietimas,
// „Dabar / Su Voluntis“ palyginimas, dažni klausimai ir langas „Prijungti mokyklą“.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/schools.css';
import { sampleSchool } from '../data/sampleSchool.js';
import { t } from './i18n.js';
import { el, icon, flashStatus, setupFaq, setupPage, showFormErrors, todayIso } from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion } from './motion.js';
import {
  classStatus,
  downloadDocx,
  downloadXlsx,
  filterClasses,
  schoolTotals,
} from './progress.js';
import { schoolReportDocx, schoolReportXlsx } from './schoolReport.js';
import { validateInvite } from './validate.js';

const GROUPS = ['', '5-8', '1-2', '3-4'];
const STATUSES = ['', 'behind', 'good'];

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

/** Ataskaitos tekstai pasirinkta kalba. */
function reportLabels(lang) {
  return {
    title: t('schools.reportTitle', lang),
    school: sampleSchool.name[lang],
    yearLabel: t('schools.schoolYear', lang),
    year: sampleSchool.schoolYear,
    dateLabel: t('schools.reportDate', lang),
    date: todayIso(),
    headers: [
      'schools.reportClass',
      'schools.reportTeacher',
      'schools.reportStudents',
      'schools.reportDone',
      'schools.reportStatus',
    ].map((key) => t(key, lang)),
    status: {
      good: t('schools.status.good', lang),
      progress: t('schools.status.progress', lang),
      behind: t('schools.status.behind', lang),
    },
    totalLabel: t('schools.reportTotal', lang),
    studentsLabel: t('schools.reportTotalStudents', lang),
    doneLabel: t('schools.reportTotalDone', lang),
  };
}

/** Atsisiunčia rodomų (pagal filtrus) klasių ataskaitą: format – 'xlsx' (Excel) arba 'docx' (Word). */
function downloadReport(format) {
  const lang = document.documentElement.lang;
  const items = filterClasses(sampleSchool.classes, filters);
  const filename = `${t('schools.reportFile', lang)}.${format}`;
  if (format === 'docx') {
    downloadDocx(filename, schoolReportDocx(items, reportLabels(lang)));
  } else {
    downloadXlsx(filename, schoolReportXlsx(items, reportLabels(lang)));
  }
  const ready = format === 'docx' ? 'schools.reportReadyDocx' : 'schools.reportReadyXlsx';
  flashStatus(document.querySelector('[data-report-status]'), t(ready, lang));
}

/**
 * Mygtukas „Mokyklos ataskaita“ atidaro mažą meniu su dviem formatais.
 * Meniu užsidaro pasirinkus, paspaudus Escape arba spustelėjus šalia.
 */
function setupReportMenu() {
  const wrap = document.querySelector('[data-report-menu]');
  const toggle = wrap.querySelector('[data-report-toggle]');
  const menu = wrap.querySelector('.s-report-menu');

  const setOpen = (open) => {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  };

  toggle.addEventListener('click', () => {
    const open = menu.hidden;
    setOpen(open);
    if (open) menu.querySelector('button').focus();
  });
  for (const option of menu.querySelectorAll('[data-report-format]')) {
    option.addEventListener('click', () => {
      downloadReport(option.dataset.reportFormat);
      setOpen(false);
      toggle.focus();
    });
  }
  wrap.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!wrap.contains(event.target)) setOpen(false);
  });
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

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'schools.faq', 4, {
  ask: { labelKey: 'ask.title', onClick: setupAsk({ formal: true }) },
});

function render(lang) {
  document.title = t('schools.pageTitle', lang);
  document.querySelector('[data-school-year]').textContent = sampleSchool.schoolYear;
  renderHeroCard(lang);
  renderClasses(lang);
  fillClassSelect(lang);
  renderTeachers(lang);
  renderFaq(lang);
}

setupReportMenu();
setupInvite();
setupPage({ page: 'mokykloms', render });
setupPageMotion({ repeat: true });
