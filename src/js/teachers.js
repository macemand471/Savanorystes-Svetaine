// Mokytojų puslapis: nuosekli instrukcija, kaip mokytojui naudotis Voluntis.
// Trys etapai (Pradžia, Mokiniai, Valandos) su sunumeruotais žingsniais ir ikonomis.
// Taip pat „Sukurti klasę“ mygtukas ir DUK.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import { t } from './i18n.js';
import { createClassHref, logOut } from './auth.js';
import { el, getCurrentUser, openDialog, setupDialog, setupFaq, setupPage } from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion, setupReveal } from './motion.js';
import { setupScrollProgress } from './scroll-progress.js';

/**
 * Instrukcijos etapai: sekcijos id faile mokytojams.html ir kiek jame žingsnių.
 * Žingsnio tekstai – messages/teachers.js: 'teachers.guide{N}.title' ir '.text'
 * (N – žingsnio numeris, skaičiuojamas ištisai per visus etapus).
 */
export const GUIDE_PHASES = [
  { id: 'pradzia', steps: 4 },
  { id: 'mokiniai', steps: 3 },
  { id: 'valandos', steps: 4 },
];

/** Pirmo etapo žingsnio numeris (žingsniai numeruojami ištisai per visus etapus). */
function firstStepNumber(phaseIndex) {
  let number = 1;
  for (let i = 0; i < phaseIndex; i++) number += GUIDE_PHASES[i].steps;
  return number;
}

// ---------- Žingsniai ----------

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Kiekvieno žingsnio ikona (SVG linijos, 24×24). Raktas – žingsnio numeris.
 * Jokių emoji: ikonos piešiamos SVG, kad visur atrodytų vienodai.
 */
const STEP_ICONS = {
  // 1. Paskyra: žmogus su pliusu
  1: ['M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M3 21c0-3.9 3.1-7 7-7s7 3.1 7 7', 'M19 8v6M16 11h6'],
  // 2. Prisijungti: rodyklė į duris
  2: ['M14 4h5v16h-5', 'M3 12h11M10 8l4 4-4 4'],
  // 3. Klasė: trys žmonės
  3: [
    'M12 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    'M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6',
    'M5 11a2.5 2.5 0 1 0 0-5M19 11a2.5 2.5 0 1 1 0-5M2 18c0-2 1.2-3.7 3-4.4M22 18c0-2-1.2-3.7-3-4.4',
  ],
  // 4. Valandų norma: taikinys
  4: [
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M12 12.5a.5.5 0 1 0 0-1 .5.5 0 0 0 0 1z',
  ],
  // 5. Kodas klasei: QR kvadratėliai
  5: ['M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z', 'M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2'],
  // 6. Mokinys įveda kodą: telefonas
  6: ['M7 3h10v18H7z', 'M11 18h2'],
  // 7. Priimti mokinius: žmogus su varnele
  7: [
    'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M3 21c0-3.9 3.1-7 7-7 1.6 0 3 .5 4.2 1.4',
    'M16 18l2 2 4-4',
  ],
  // 8. Stebėti valandas: stulpeliai
  8: ['M4 20h16', 'M7 16v-4M12 16V7M17 16v-7'],
  // 9. Mokyklos veikla: kalendorius
  9: ['M4 6h16v14H4z', 'M4 10h16M8 3v4M16 3v4'],
  // 10. Patvirtinti valandas: varnelė apskritime
  10: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M8 12.5l2.5 2.5L16 9.5'],
  // 11. Į el. dienyną: atsisiuntimas
  11: ['M12 4v11M7 10l5 5 5-5', 'M4 19h16'],
};

function stepIcon(number) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'tg-icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of STEP_ICONS[number] ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Viena žingsnio kortelė: ikona, numeris kampe, pavadinimas ir trumpas tekstas. */
function renderStep(number, language) {
  // Kortelių spalvos kartojasi kas 4 žingsnius (kaip puslapyje „Mokiniams“).
  // Numerių kortelėse nerodome: eilės tvarką ekrano skaitytuvams pasako <ol>.
  const li = el('li', `tg-step tg-c${((number - 1) % 4) + 1}`);
  const head = el('div', 'tg-step-head');
  head.append(
    stepIcon(number),
    el('h3', 'tg-step-title', t(`teachers.guide${number}.title`, language)),
  );
  li.append(head, el('p', 'tg-step-text', t(`teachers.guide${number}.text`, language)));
  return li;
}

function renderGuide(language) {
  GUIDE_PHASES.forEach((phase, index) => {
    const list = document.querySelector(`[data-guide-phase="${index + 1}"]`);
    const first = firstStepNumber(index);
    list.start = first; // ekrano skaitytuvas skaitys teisingą numerį
    const items = [];
    for (let i = 0; i < phase.steps; i++) items.push(renderStep(first + i, language));
    list.replaceChildren(...items);
  });
}

// ---------- „Sukurti klasę“ ----------

// Klasę kuria tik prisijungęs mokytojas savo erdvėje (žr. createClassHref faile auth.js).
// Neprisijungusį mygtukas veda prisijungti. Prisijungusiam kitos rolės vartotojui
// (pvz. organizacijai) vietoj prisijungimo formos parodome paaiškinimą.
async function setupCreateClassLinks() {
  const user = await getCurrentUser();
  const links = document.querySelectorAll('[data-create-class]');
  for (const link of links) link.href = createClassHref(user);
  if (!user || user.role === 'teacher') return;

  const dialog = document.getElementById('tik-mokytojams');
  setupDialog(dialog);
  for (const link of links) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog(dialog);
    });
  }
  // Nauja paskyra kuriama atsijungus, kitaip registracija liktų prisijungus kaip organizacija.
  const register = dialog.querySelector('[data-register-teacher]');
  register.addEventListener('click', async () => {
    register.disabled = true;
    await logOut();
    globalThis.location.assign('/registracija?role=teacher');
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'teachers.faq', 4, {
  ask: { labelKey: 'ask.title', onClick: setupAsk({ formal: true }) },
});

function render(language) {
  document.title = t('teachers.pageTitle', language);
  renderGuide(language);
  renderFaq(language);
}

setupCreateClassLinks();
setupPage({ page: 'mokytojams', render });
// Slinkimo juosta kairėje, kaip pagrindiniame puslapyje (matoma tik plačiame ekrane).
setupScrollProgress(document.querySelector('[data-site-header]'));
setupPageMotion();
// Žingsniai atsiranda slenkant, kiekvieno etapo – iš eilės (skaičiuojame atskirai kiekvienam etapui).
setupReveal([{ selector: '.tg-phase-head' }, { selector: '.tg-not' }]);
document.querySelectorAll('.tg-steps').forEach((list) => {
  setupReveal([{ selector: ':scope > li', stagger: true }], list);
});
