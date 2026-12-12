// Bendra žingsnių instrukcija viešiems puslapiams „Mokytojams“ ir „Organizacijoms“:
// keli etapai (pvz. Pradžia, Veiklos, Valandos), kiekviename – kortelės su ikona,
// pavadinimu ir trumpu tekstu. Stilius – src/styles/guide.css (klasės tg-…).
import { t } from './i18n.js';
import { el } from './layout.js';
import { setupReveal } from './motion.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Pirmo etapo žingsnio numeris (žingsniai numeruojami ištisai per visus etapus). */
export function firstStepNumber(phases, phaseIndex) {
  let number = 1;
  for (let i = 0; i < phaseIndex; i++) number += phases[i].steps;
  return number;
}

/** SVG ikona iš linijų sąrašo (24×24). Jokių emoji: ikonos piešiamos SVG. */
function stepIcon(paths) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'tg-icon');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/** Viena žingsnio kortelė: ikona, pavadinimas ir trumpas tekstas. */
function renderStep(number, keyPrefix, icons, language) {
  // Kortelių spalvos kartojasi kas 4 žingsnius (kaip puslapyje „Mokiniams“).
  // Numerių kortelėse nerodome: eilės tvarką ekrano skaitytuvams pasako <ol>.
  const li = el('li', `tg-step tg-c${((number - 1) % 4) + 1}`);
  const head = el('div', 'tg-step-head');
  head.append(
    stepIcon(icons[number]),
    el('h3', 'tg-step-title', t(`${keyPrefix}${number}.title`, language)),
  );
  li.append(head, el('p', 'tg-step-text', t(`${keyPrefix}${number}.text`, language)));
  return li;
}

/**
 * Nupiešia visų etapų korteles į <ol data-guide-phase="1">, <ol data-guide-phase="2"> ir t. t.
 * Žingsnio tekstai: `${keyPrefix}{N}.title` ir `.text` (N skaičiuojamas ištisai per visus etapus).
 */
export function renderGuide({ phases, keyPrefix, icons, language }) {
  phases.forEach((phase, index) => {
    const list = document.querySelector(`[data-guide-phase="${index + 1}"]`);
    const first = firstStepNumber(phases, index);
    list.start = first; // ekrano skaitytuvas skaitys teisingą numerį
    const items = [];
    for (let i = 0; i < phase.steps; i++) {
      items.push(renderStep(first + i, keyPrefix, icons, language));
    }
    list.replaceChildren(...items);
  });
}

/** Etapų antraštės ir kortelės atsiranda slenkant, kiekvieno etapo kortelės – iš eilės.
    repeat: true – nuslinkus ir grįžus animacija pasikartoja. */
export function setupGuideReveal({ repeat = false } = {}) {
  setupReveal([{ selector: '.tg-phase-head' }, { selector: '.tg-not' }], document, { repeat });
  document.querySelectorAll('.tg-steps').forEach((list) => {
    setupReveal([{ selector: ':scope > li', stagger: true }], list, { repeat });
  });
}
