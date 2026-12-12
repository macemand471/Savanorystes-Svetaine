// Mokinio profilis (mokinys/index.html): vardas, surinktos valandos ir veiklų sąrašas.
// Puslapį mato tik prisijungęs mokinys (žr. guardStudentArea faile layout.js).
// Valandos kol kas pavyzdinės (src/data/sampleStudent.js), kol jų nesaugome duomenų bazėje.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/student.css';
import { sampleStudent } from '../data/sampleStudent.js';
import { t } from './i18n.js';
import { el, getCurrentUser, setupPage } from './layout.js';
import { formatDate } from './filter.js';
import { progressPercent } from './progress.js';
import { countUp, prefersReducedMotion, setupPageMotion, setupReveal } from './motion.js';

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

function renderName(user) {
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  document.querySelector('[data-student-name]').textContent = name;
  document.querySelector('[data-student-meta]').textContent =
    `${sampleStudent.className} · ${sampleStudent.school}`;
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

let user = null;

function render(lang) {
  document.title = t('student.pageTitle', lang);
  renderName(user);
  renderHours(lang);
  renderActivities(lang);
}

setupPage({ page: 'profilis', render });
getCurrentUser().then((current) => {
  user = current;
  renderName(user);
  startMotion();
});

/**
 * Tos pačios animacijos kaip kituose puslapiuose. Paleidžiame tik dabar, nes iki
 * prisijungimo patikrinimo turinys paslėptas ir animacijos nebūtų matomos.
 */
function startMotion() {
  if (prefersReducedMotion()) return;
  // Tamsi kortelė: skaičiai suskaičiuoja nuo nulio, juosta prisipildo.
  setupPageMotion();
  countUp(document.querySelector('[data-hours-confirmed]'), { delay: 450 });
  // „Mano veiklos“: antraštė ir eilutės iškyla viena po kitos.
  setupReveal([
    { selector: '.s-list-section .p-panel-head' },
    { selector: '.s-row', stagger: true },
  ]);
}
