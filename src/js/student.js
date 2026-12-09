// Mokinio profilis (mokinys/index.html): vardas, surinktos valandos ir veiklų sąrašas.
// Puslapį mato tik prisijungęs mokinys (žr. guardStudentArea faile layout.js).
// Valandos kol kas pavyzdinės (src/data/sampleStudent.js), kol jų nesaugome duomenų bazėje.
// Skiltis „Mano klasė“: prisijungimas prie mokytojo klasės su kodu ir mokytojo sukurtos veiklos.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organization.css';
import '../styles/student.css';
import { sampleStudent } from '../data/sampleStudent.js';
import { t } from './i18n.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  setupDialog,
  setupPage,
  showFormErrors,
  todayIso,
} from './layout.js';
import { formatDate } from './filter.js';
import { progressPercent } from './progress.js';
import { loadAllClasses } from './teacherClasses.js';
import { loadActivities } from './schoolActivities.js';
import { announcementsFor, loadAnnouncements } from './classAnnouncements.js';
import {
  findClassByCode,
  loadJoinedClassId,
  saveJoinedClassId,
  upcomingClassActivities,
} from './studentClass.js';

/** Valandų suma pagal būseną: { confirmed, pending }. Atmestos neskaičiuojamos. */
export function studentHours(activities) {
  const sum = (status) =>
    activities.filter((a) => a.status === status).reduce((total, a) => total + a.hours, 0);
  return { confirmed: sum('confirmed'), pending: sum('pending') };
}

/** Skaičius su kableliu lietuviškai (2,5) ir tašku angliškai (2.5). */
function formatHours(n, lang) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'lt-LT').format(n);
}

// Klasės, prie kurių galima prisijungti (kol nėra duomenų bazės – iš šios naršyklės).
const classes = loadAllClasses();
const joinedClass = () => classes.find((c) => c.id === loadJoinedClassId()) ?? null;

function renderName(user) {
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  document.querySelector('[data-student-name]').textContent = name;
  const className = joinedClass()?.name ?? sampleStudent.className;
  document.querySelector('[data-student-meta]').textContent =
    `${className} · ${sampleStudent.school}`;
}

function renderHours(lang) {
  const { requiredHours, activities } = sampleStudent;
  const { confirmed, pending } = studentHours(activities);
  const percent = progressPercent(confirmed, requiredHours);

  document.querySelector('[data-hours-confirmed]').textContent = formatHours(confirmed, lang);
  document.querySelector('[data-hours-of]').textContent = t('student.ofRequired', lang).replace(
    '{n}',
    formatHours(requiredHours, lang),
  );

  const bar = document.querySelector('[data-hours-bar]');
  bar.setAttribute('aria-valuenow', String(percent));
  bar.setAttribute('aria-label', t('student.progressLabel', lang));
  bar.querySelector('span').style.width = `${percent}%`;

  const left = Math.max(0, requiredHours - confirmed);
  document.querySelector('[data-hours-status]').textContent =
    left === 0
      ? t('student.done', lang)
      : t('student.left', lang).replace('{n}', formatHours(left, lang));

  document.querySelector('[data-stat-confirmed]').textContent = formatHours(confirmed, lang);
  document.querySelector('[data-stat-pending]').textContent = formatHours(pending, lang);
  document.querySelector('[data-stat-required]').textContent = formatHours(requiredHours, lang);
}

/** Veiklų sąrašas: naujausios viršuje. */
function renderActivities(lang) {
  const list = document.querySelector('[data-student-list]');
  const items = [...sampleStudent.activities].sort((a, b) => b.date.localeCompare(a.date));
  if (items.length === 0) {
    list.replaceChildren(el('li', 's-empty', t('student.empty', lang)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const row = el('li', 's-row');
      const main = el('div', 's-row-main');
      main.append(el('p', 's-row-title', item.title), el('p', 'p-small', item.organization));
      const date = el('time', 's-row-date', formatDate(item.date, lang));
      date.dateTime = item.date;
      const hours = el(
        'p',
        's-row-hours',
        `${formatHours(item.hours, lang)} ${t('student.hours', lang)}`,
      );
      const badge = el(
        'span',
        `p-badge p-badge-${item.status}`,
        t(`student.status.${item.status}`, lang),
      );
      row.append(main, date, hours, badge);
      return row;
    }),
  );
}

// ---------- Mano klasė ----------

/** Viena mokytojo veikla: pavadinimas, data, valandos, likusios vietos. */
function classActivityRow(item, lang) {
  const row = el('li', 'g-row');
  const main = el('div', 'g-row-main');
  main.append(
    el('p', 'g-row-title', item.title),
    el(
      'p',
      'p-small',
      `${formatDate(item.date, lang)} · ${formatHours(item.hours, lang)} ${t('student.hours', lang)}`,
    ),
  );
  const left = Math.max(0, item.spots - item.registered);
  const spots = el('p', 'g-row-spots', t('join.spotsLeft', lang).replace('{n}', String(left)));
  row.append(main, spots, el('span', 'p-badge', t('join.badge', lang)));
  return row;
}

/** Klasės aprašymas ir mokytojo skelbimai (naujausi viršuje). Be klasės – nieko. */
function renderClassNews(klass, lang) {
  document.querySelector('[data-class-desc]').textContent = klass?.description ?? '';
  const items = klass ? announcementsFor(klass.id, loadAnnouncements()) : [];
  document.querySelector('[data-class-news]').hidden = items.length === 0;
  document.querySelector('[data-class-news-list]').replaceChildren(
    ...items.map((item) => {
      const row = el('li', 's-news-item');
      const date = el('time', 'p-small', formatDate(item.date, lang));
      date.dateTime = item.date;
      row.append(date, el('p', 's-news-text', item.text));
      return row;
    }),
  );
}

function renderClass(lang) {
  const klass = joinedClass();
  const title = document.querySelector('[data-class-title]');
  const text = document.querySelector('[data-class-text]');
  const list = document.querySelector('[data-class-activities]');
  // Neprisijungusiam – mygtukas viršuje „Prisijungti prie klasės“, prisijungusiam – „Keisti klasę“.
  document.querySelector('[data-class-change]').hidden = !klass;
  document.querySelector('[data-join-button]').hidden = Boolean(klass);
  renderClassNews(klass, lang);

  if (!klass) {
    title.textContent = t('join.noClassTitle', lang);
    text.textContent = t('join.noClassText', lang);
    list.replaceChildren();
    return;
  }
  title.textContent = t('join.classTitle', lang).replace('{name}', klass.name);
  text.textContent = t('join.classText', lang);
  const items = upcomingClassActivities(klass.id, loadActivities(), todayIso());
  list.replaceChildren(
    ...(items.length === 0
      ? [el('li', 'g-empty', t('join.empty', lang))]
      : items.map((item) => classActivityRow(item, lang))),
  );
}

/** Langas „Prisijunk prie klasės“: patikrina kodą, įsimena klasę ir parodo jos veiklas. */
function setupJoinDialog() {
  const dialog = document.getElementById('prisijungti-klase');
  const form = dialog.querySelector('[data-join-form]');
  setupDialog(dialog);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const lang = document.documentElement.lang;
    const { klass, error } = findClassByCode(form.elements.code.value, classes);
    if (showFormErrors(form, ['code'], error ? { code: error } : {}, lang)) {
      form.elements.code.focus();
      return;
    }
    saveJoinedClassId(klass.id);
    form.reset();
    dialog.close();
    render(lang);
    flashStatus(
      document.querySelector('[data-join-status]'),
      t('join.joined', lang).replace('{name}', klass.name),
      8000,
    );
    document.getElementById('mano-klase').scrollIntoView({ block: 'start' });
  });
}

let user = null;

function render(lang) {
  document.title = t('student.pageTitle', lang);
  renderName(user);
  renderHours(lang);
  renderClass(lang);
  renderActivities(lang);
}

setupJoinDialog();

setupPage({ page: 'profilis', render });
getCurrentUser().then((current) => {
  user = current;
  renderName(user);
});
