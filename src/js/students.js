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

// Kiekvieno žingsnio piešinėlis: sėkla, daigas, augalas, medis (augimas iki patvirtintų valandų).
// Formos piešiamos 64×64 plote, spalva – srities spalva iš CSS (currentColor).
const SVG_NS = 'http://www.w3.org/2000/svg';
const GROUND = [
  'path',
  {
    d: 'M8 58h48',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '3',
    'stroke-linecap': 'round',
  },
];
const STEP_PLANTS = {
  1: [GROUND, ['ellipse', { cx: '32', cy: '50', rx: '9', ry: '6' }]],
  2: [
    GROUND,
    [
      'path',
      {
        d: 'M32 58V36',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '3',
        'stroke-linecap': 'round',
      },
    ],
    [
      'path',
      { d: 'M32 40c-2-10-10-14-18-13 1 9 8 14 18 13zM32 38c2-10 10-14 18-13-1 9-8 14-18 13z' },
    ],
  ],
  3: [
    GROUND,
    [
      'path',
      {
        d: 'M32 58V18',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '3',
        'stroke-linecap': 'round',
      },
    ],
    [
      'path',
      {
        d: 'M32 46c-2-9-9-12-16-11 1 8 7 12 16 11zM32 34c2-9 9-12 16-11-1 8-7 12-16 11zM32 22c-1-8 3-13 8-15 2 7-1 13-8 15z',
      },
    ],
  ],
  4: [
    GROUND,
    [
      'path',
      {
        d: 'M32 58V34',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '3.5',
        'stroke-linecap': 'round',
      },
    ],
    ['circle', { cx: '32', cy: '24', r: '16' }],
    ['circle', { cx: '20', cy: '32', r: '9' }],
    ['circle', { cx: '44', cy: '32', r: '9' }],
  ],
};

function plantIcon(step) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'sd-step-plant');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'currentColor');
  for (const [tag, attrs] of STEP_PLANTS[step]) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}

function renderSteps(language) {
  const items = [];
  for (let i = 1; i <= STEPS; i++) {
    const li = el('li', `sd-step sd-step-${i}`);
    const num = el('span', 'sd-step-num', String(i));
    num.setAttribute('aria-hidden', 'true');
    li.append(
      plantIcon(i),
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
    // Ikona spalvotame apskritime (kaip veiklų filtre) ir pavadinimas
    const circle = el('span', 'sd-area-circle');
    circle.append(icon(`area-${key}`, 'sd-area-icon'));
    const head = el('span', 'sd-area-head');
    head.append(circle, el('span', 'sd-area-tag', name[language] ?? name.lt));
    link.append(
      head,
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
// Animacijos kartojasi, kai grįžti slinkdamas (kaip pagrindiniame puslapyje).
setupPageMotion({ repeat: true });
setupReveal(
  [{ selector: '.sd-areas > li, .sd-why > li', stagger: true }, { selector: '.sd-quote-text' }],
  document,
  {
    repeat: true,
  },
);

getCurrentUser().then((user) => {
  isStudent = user?.role === 'student';
  if (isStudent) renderStartLinks(document.documentElement.lang);
});
