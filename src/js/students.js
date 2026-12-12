// Puslapis „Mokiniams“: kaip tai veikia, ką gali veikti (sritys), kodėl verta, tėvams ir DUK.
// Viršuje – pavyzdinė „Tavo valandos“ kortelė (tikrų duomenų čia nėra).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/students.css';
import { sampleStudent, sampleStudentPreview } from '../data/sampleStudent.js';
import { categories } from '../data/catalog.js';
import { t } from './i18n.js';
import { el, getCurrentUser, icon, setupFaq, setupPage } from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion, setupReveal } from './motion.js';
import { progressPercent } from './progress.js';

const STEPS = 4;
const FAQ_COUNT = 5;
const WHY = [
  { key: 'hours', icon: 'check' },
  { key: 'people', icon: 'people' },
  { key: 'skills', icon: 'verified' },
];
const PARENT_POINTS = 4;

// Jau prisijungęs mokinys mygtukais „Registruotis“ nueina tiesiai į savo erdvę.
let isStudent = false;

// ---------- Pavyzdinė kortelė ----------

function renderCard(language) {
  const { confirmedHours, activities } = sampleStudentPreview;
  const required = sampleStudent.requiredHours;
  const percent = progressPercent(confirmedHours, required);
  document.querySelector('[data-stat="hours"]').textContent = String(confirmedHours);
  document.querySelector('[data-stat="activities"]').textContent = String(activities);
  document.querySelector('[data-stat="left"]').textContent = String(
    Math.max(required - confirmedHours, 0),
  );
  const bar = document.querySelector('[data-hours-bar]');
  bar.setAttribute('aria-valuenow', String(percent));
  bar.setAttribute('aria-label', t('students.barLabel', language));
  bar.firstElementChild.style.width = `${percent}%`;
}

// ---------- Žingsniai ----------

function renderSteps(language) {
  const items = [];
  for (let i = 1; i <= STEPS; i++) {
    const li = el('li', `sd-step sd-step-${i}`);
    const num = el('span', 'sd-step-num', String(i));
    num.setAttribute('aria-hidden', 'true');
    li.append(
      num,
      el('h3', '', t(`students.step${i}.title`, language)),
      el('p', '', t(`students.step${i}.text`, language)),
    );
    items.push(li);
  }
  document.querySelector('[data-steps]').replaceChildren(...items);
}

// ---------- Sritys (nuorodos į veiklų sąrašą su filtru) ----------

function renderAreas(language) {
  const items = Object.entries(categories).map(([key, name]) => {
    const li = el('li');
    const link = el('a', `sd-area sd-area-${key}`);
    link.href = `/veiklos?category=${key}`;
    link.append(
      el('span', 'sd-area-tag', name[language] ?? name.lt),
      el('span', 'sd-area-text', t(`students.area.${key}`, language)),
      icon('chevron', 'h-icon sd-area-arrow'),
    );
    li.append(link);
    return li;
  });
  document.querySelector('[data-areas]').replaceChildren(...items);
}

// ---------- Kodėl verta ----------

function renderWhy(language) {
  const items = WHY.map(({ key, icon: kind }) => {
    const li = el('li', 'sd-why-item');
    li.append(
      icon(kind, 'h-icon sd-why-icon'),
      el('h3', '', t(`students.why.${key}.title`, language)),
      el('p', '', t(`students.why.${key}.text`, language)),
    );
    return li;
  });
  document.querySelector('[data-why]').replaceChildren(...items);
}

// ---------- Tėvams ----------

function renderParents(language) {
  const items = [];
  for (let i = 1; i <= PARENT_POINTS; i++) {
    const li = el('li');
    li.append(
      icon('check', 'h-icon sd-check'),
      el('span', '', t(`students.parents${i}`, language)),
    );
    items.push(li);
  }
  document.querySelector('[data-parents]').replaceChildren(...items);
}

// ---------- Mygtukai „Registruotis“ ----------

function renderStartLinks(language) {
  for (const link of document.querySelectorAll('[data-start]')) {
    link.href = isStudent ? '/mokinys' : '/registracija?role=student';
    link.textContent = t(isStudent ? 'students.toProfile' : 'students.register', language);
  }
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'students.faq', FAQ_COUNT, {
  ask: { labelKey: 'ask.title', onClick: setupAsk() },
});

function render(language) {
  document.title = t('students.pageTitle', language);
  renderCard(language);
  renderSteps(language);
  renderAreas(language);
  renderWhy(language);
  renderParents(language);
  renderStartLinks(language);
  renderFaq(language);
}

setupPage({ page: 'mokiniams', render });
setupPageMotion();
setupReveal([{ selector: '.sd-areas > li, .sd-why > li', stagger: true }]);

getCurrentUser().then((user) => {
  isStudent = user?.role === 'student';
  if (isStudent) renderStartLinks(document.documentElement.lang);
});
