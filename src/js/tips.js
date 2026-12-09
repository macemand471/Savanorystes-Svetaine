// Patarimai: debesėlis, kuris žingsnis po žingsnio parodo, kur kas yra puslapyje.
// Kol kas patarimai yra tik mokytojo erdvėje. Jei pasiteisins, pridėsime ir kitiems puslapiams:
// užtenka į TIPS įrašyti puslapio vardą ir žingsnius, o tekstus – į messages/settings.js.
import { getLang, t } from './i18n.js';

/**
 * Kiekvieno puslapio žingsniai. `target` – CSS selektorius elementui, prie kurio rodomas debesėlis.
 * Tekstai: `tips.<puslapis>.<žingsnio nr>.title` ir `.text`.
 */
export const TIPS = {
  klases: [
    { target: '[data-classes]' },
    { target: '.m-code' },
    { target: '#tab-pending' },
    { target: '#tab-export' },
    { target: '.p-hero [data-open="nauja-veikla"]' },
    { target: '[data-settings-toggle]' },
  ],
  'mokyklos-veiklos': [
    { target: '[data-top-create] [data-open="nauja-veikla"]' },
    { target: '[data-activity-list]' },
    { target: '[data-settings-toggle]' },
  ],
};

const ENABLED_KEY = 'voluntis-tips';
const SEEN_KEY = 'voluntis-tips-seen';

/** Ar šiame puslapyje yra patarimų. */
export function hasTips(page) {
  return Boolean(TIPS[page]);
}

/** Patarimai įjungti, kol vartotojas jų neišjungė nustatymuose. */
export function tipsEnabled() {
  return globalThis.localStorage?.getItem(ENABLED_KEY) !== 'off';
}

export function setTipsEnabled(on) {
  globalThis.localStorage?.setItem(ENABLED_KEY, on ? 'on' : 'off');
  document.dispatchEvent(new CustomEvent('voluntis:tips'));
}

/** Puslapiai, kurių patarimus vartotojas jau peržiūrėjo (kad nerodytume kaskart iš naujo). */
function seenPages() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(SEEN_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function markSeen(page, seen = true) {
  const pages = seenPages().filter((name) => name !== page);
  if (seen) pages.push(page);
  globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify(pages));
}

/**
 * Kur dėti debesėlį, kad jis tilptų ekrane. Grąžina { top, left, arrow, below }.
 * Grąžina ir `arrowShown` – ar rodyklė rodo į elementą.
 * `rect` – elemento vieta ekrane, `bubble` – debesėlio { width, height }, `view` – ekrano { width, height }.
 * Pirmiausia bandome po elementu; jei netelpa, o virš jo vietos yra, – virš.
 */
export function placeBubble(rect, bubble, view, gap = 14, margin = 12) {
  const fitsBelow = rect.bottom + gap + bubble.height <= view.height - margin;
  const fitsAbove = rect.top - gap - bubble.height >= margin;
  const below = fitsBelow || !fitsAbove;
  const wanted = below ? rect.bottom + gap : rect.top - gap - bubble.height;
  // Jei elementas labai aukštas ir debesėlis netelpa nei po juo, nei virš jo,
  // dedame jį ekrano apačioje (ant elemento) ir rodyklės nerodome.
  const top = Math.min(Math.max(wanted, margin), view.height - bubble.height - margin);
  const centre = rect.left + rect.width / 2;
  const maxLeft = Math.max(margin, view.width - bubble.width - margin);
  const left = Math.min(Math.max(centre - bubble.width / 2, margin), maxLeft);
  // Rodyklė rodo į elemento vidurį, bet neišlenda už debesėlio kampų.
  const arrow = Math.min(Math.max(centre - left, 24), bubble.width - 24);
  const arrowShown = top === wanted;
  return {
    top: Math.round(top),
    left: Math.round(left),
    arrow: Math.round(arrow),
    below,
    arrowShown,
  };
}

/** Ar elementas matomas (ne paslėptas ir turi dydį). */
function isVisible(node) {
  if (!node) return false;
  const rect = node.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

let tour = null; // { page, steps, index, bubble, target }

function button(className, key, onClick) {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = className;
  node.dataset.key = key;
  node.addEventListener('click', onClick);
  return node;
}

function buildBubble() {
  const bubble = document.createElement('div');
  bubble.className = 'tip';
  bubble.setAttribute('role', 'dialog');
  bubble.setAttribute('aria-labelledby', 'patarimas-pavadinimas');
  bubble.setAttribute('aria-describedby', 'patarimas-tekstas');

  const close = button('tip-close', 'tips.close', () => finish());
  close.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>'; // mūsų SVG
  const step = document.createElement('p');
  step.className = 'tip-step';
  const title = document.createElement('p');
  title.className = 'tip-title';
  title.id = 'patarimas-pavadinimas';
  const text = document.createElement('p');
  text.className = 'tip-text';
  text.id = 'patarimas-tekstas';

  const actions = document.createElement('div');
  actions.className = 'tip-actions';
  const back = button('h-btn h-btn-line h-btn-small tip-back', 'tips.back', () => go(-1));
  const next = button('h-btn h-btn-yellow h-btn-small tip-next', 'tips.next', () => go(1));
  actions.append(back, next);

  bubble.append(close, step, title, text, actions);
  bubble.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      finish();
    }
  });
  document.body.append(bubble);
  return bubble;
}

/** Surašo debesėlio tekstus pagal kalbą (kviečiama ir pakeitus kalbą). */
export function refreshTips(lang = getLang()) {
  if (!tour) return;
  const { bubble, steps, index, page } = tour;
  const n = steps[index].number;
  const last = index === steps.length - 1;
  bubble.querySelector('.tip-step').textContent = t('tips.step', lang)
    .replace('{n}', String(index + 1))
    .replace('{m}', String(steps.length));
  bubble.querySelector('.tip-title').textContent = t(`tips.${page}.${n}.title`, lang);
  bubble.querySelector('.tip-text').textContent = t(`tips.${page}.${n}.text`, lang);
  bubble.querySelector('.tip-close').setAttribute('aria-label', t('tips.close', lang));
  const back = bubble.querySelector('.tip-back');
  back.textContent = t('tips.back', lang);
  back.hidden = index === 0;
  bubble.querySelector('.tip-next').textContent = t(last ? 'tips.done' : 'tips.next', lang);
}

/** Perskaičiuoja debesėlio vietą (slenkant ar pakeitus lango dydį). */
function position() {
  if (!tour) return;
  const { bubble, target } = tour;
  const spot = placeBubble(
    target.getBoundingClientRect(),
    { width: bubble.offsetWidth, height: bubble.offsetHeight },
    { width: globalThis.innerWidth, height: globalThis.innerHeight },
  );
  bubble.style.top = `${spot.top}px`;
  bubble.style.left = `${spot.left}px`;
  bubble.style.setProperty('--tip-arrow', `${spot.arrow}px`);
  bubble.classList.toggle('is-above', !spot.below);
  bubble.classList.toggle('no-arrow', !spot.arrowShown);
}

function show(index) {
  tour.target?.classList.remove('tip-target');
  tour.index = index;
  tour.target = document.querySelector(tour.steps[index].target);
  tour.target.classList.add('tip-target');
  refreshTips();
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  tour.target.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  position();
  // Mygtukas „Toliau“ gauna fokusą: paspaudus Enter ar tarpą pereinama prie kito žingsnio.
  tour.bubble.querySelector('.tip-next').focus({ preventScroll: true });
}

function go(step) {
  const index = tour.index + step;
  if (index >= tour.steps.length) finish();
  else if (index >= 0) show(index);
}

/**
 * Patarimai baigti (paskutinis žingsnis arba „Uždaryti“): debesėlį paslepiame ir patarimus išjungiame.
 * Paskutiniame žingsnyje parodome, kad nustatymuose juos galima įjungti iš naujo.
 */
function finish() {
  if (!tour) return;
  markSeen(tour.page);
  stopTips();
  setTipsEnabled(false);
}

/**
 * Rodyklės klaviatūroje: → kitas žingsnis, ← ankstesnis.
 * Kai rašoma į laukelį, rodyklių neperimame.
 */
function onArrowKey(event) {
  if (!tour || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  if (event.key === 'ArrowRight') go(1);
  else if (event.key === 'ArrowLeft') go(-1);
  else return;
  event.preventDefault();
}

/** Paslepia debesėlį (pvz. išjungus patarimus nustatymuose). */
export function stopTips() {
  if (!tour) return;
  tour.target?.classList.remove('tip-target');
  tour.bubble.remove();
  globalThis.removeEventListener('scroll', position);
  globalThis.removeEventListener('resize', position);
  document.removeEventListener('keydown', onArrowKey);
  tour = null;
}

/**
 * Pradeda puslapio patarimus, jei jie įjungti ir dar nežiūrėti.
 * `restart: true` – rodyti iš naujo, net jei jau žiūrėti (įjungus jungiklį).
 */
export function startTips(page, { restart = false } = {}) {
  if (!hasTips(page) || !tipsEnabled()) return;
  if (restart) markSeen(page, false);
  if (seenPages().includes(page)) return;
  // Praleidžiame žingsnius, kurių elemento šiuo metu nesimato.
  const steps = TIPS[page]
    .map((step, i) => ({ ...step, number: i + 1 }))
    .filter((step) => isVisible(document.querySelector(step.target)));
  if (steps.length === 0) return;
  stopTips();
  tour = { page, steps, index: 0, bubble: buildBubble(), target: null };
  globalThis.addEventListener('scroll', position, { passive: true });
  globalThis.addEventListener('resize', position);
  document.addEventListener('keydown', onArrowKey);
  show(0);
}
