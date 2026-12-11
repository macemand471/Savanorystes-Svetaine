// Pagrindinio puslapio logika: žemėlapis, seniūnijos veiklos
// ir skiltys „Kaip Voluntis padeda“ (mokiniams, mokytojams, mokykloms).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/home.css';
import { districts, categories } from '../data/catalog.js';
import { districtShapes, MAP_VIEWBOX } from '../data/vilniusMap.js';
import { countText, getLang, t } from './i18n.js';
import { el, getCurrentUser, icon, setupPage } from './layout.js';
import { filterOpportunities, formatDate, searchUrl } from './filter.js';
import { prefersReducedMotion, replayClass, setupReveal } from './motion.js';
import { fetchPublicActivities } from './publicActivities.js';
import { startCity } from './city3d.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CARDS_PER_DISTRICT = 3;
const PINE_TONES = 4; // kiek skirtingų miško atspalvių žemėlapyje
// Dvi eglutės viename 26×26 rašto langelyje.
const PINE_TREES = 'M6 4l4 7H7.5l3.5 6H1l3.5-6H2zM19 15l3.5 6h-2l3 5h-9l3-5h-2z';

// Pradžioje jokia seniūnija nepasirinkta (null): mokinys pats ją paspaudžia žemėlapyje.
// Kol nieko nepasirinkta, po žemėlapiu rodome artimiausias visų seniūnijų veiklas.
let selectedDistrict = null;

// Veiklos iš duomenų bazės (tik patvirtintų organizacijų). Kol neatėjo – tuščias sąrašas.
let opportunities = [];

/** Kai veiklų nėra: jei jų nėra visai – „Kol kas veiklų nėra“, kitaip – „Šiame rajone nėra“. */
const emptyKey = () => (opportunities.length === 0 ? 'home.noneYet' : 'home.districtEmpty');

const districtName = (key, lang) => districts[key]?.[lang] ?? key;

// ---------- Žemėlapis ----------

function buildMap(container) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', MAP_VIEWBOX);
  svg.setAttribute('role', 'group');
  svg.setAttribute('class', 'h-map-svg');

  const shapes = document.createElementNS(SVG_NS, 'g');
  const labels = document.createElementNS(SVG_NS, 'g');
  labels.setAttribute('class', 'h-map-labels');
  labels.setAttribute('aria-hidden', 'true');

  districtShapes.forEach(({ id, d, label, labelSize }, index) => {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('id', `sen-${id}`);
    // Seniūnijos pakaitomis keturių miško atspalvių, kad ribos geriau matytųsi.
    path.setAttribute('class', `h-map-district tone-${index % PINE_TONES}`);
    path.setAttribute('role', 'button');
    path.setAttribute('tabindex', '0');
    path.dataset.district = id;
    shapes.append(path);

    if (label) {
      const text = document.createElementNS(SVG_NS, 'text');
      text.setAttribute('x', label[0]);
      text.setAttribute('y', label[1]);
      text.setAttribute('font-size', labelSize);
      text.dataset.district = id;
      labels.append(text);
    }
  });

  // Punktyrinis pasirinktos seniūnijos kontūras piešiamas virš visų kitų.
  const outline = document.createElementNS(SVG_NS, 'use');
  outline.setAttribute('class', 'h-map-outline');
  outline.setAttribute('aria-hidden', 'true');

  // Pasirinktos seniūnijos pavadinimas: didesnis, ant tamsios „lentelės“, virš visko.
  const picked = document.createElementNS(SVG_NS, 'g');
  picked.setAttribute('class', 'h-map-picked');
  picked.setAttribute('aria-hidden', 'true');
  picked.append(
    document.createElementNS(SVG_NS, 'path'),
    document.createElementNS(SVG_NS, 'rect'),
    document.createElementNS(SVG_NS, 'text'),
  );

  // „Pakelta“ seniūnija: užvedus pelę jos kopija iškyla virš kitų su šešėliu.
  const lift = document.createElementNS(SVG_NS, 'use');
  lift.setAttribute('class', 'h-map-lift');
  lift.setAttribute('aria-hidden', 'true');

  svg.append(buildPinePatterns(), shapes, lift, outline, labels, picked);
  container.replaceChildren(svg);

  svg.addEventListener('click', (event) => {
    const key = event.target.closest('[data-district]')?.dataset.district;
    if (key) selectDistrict(key);
  });
  // Užvedus pelę ar fokusą ant seniūnijos, ji pakyla, o jos pavadinimas paryškinamas.
  const setHover = (event, on) => {
    const key = event.target.dataset?.district;
    if (!key) return;
    labels.querySelector(`[data-district="${key}"]`)?.classList.toggle('is-hover', on);
    liftDistrict(svg, on ? key : null);
  };
  svg.addEventListener('pointerover', (event) => setHover(event, true));
  svg.addEventListener('pointerout', (event) => setHover(event, false));
  svg.addEventListener('focusin', (event) => setHover(event, true));
  svg.addEventListener('focusout', (event) => setHover(event, false));

  svg.addEventListener('keydown', (event) => {
    const key = event.target.dataset?.district;
    if (key && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault(); // kad tarpas neslinktų puslapio
      selectDistrict(key);
    }
  });
}

/**
 * Žemėlapio „Pušynas“ raštai: tamsus fonas su dviem eglutėmis, kartojamas per visą seniūniją.
 * Keturi atspalviai (pusynas-0...3) ir šviesesnis, kai užvesta pelė (pusynas-hover).
 * Spalvos – CSS kintamieji faile home.css (--map-tone-0 ir t. t.).
 */
function buildPinePatterns() {
  const defs = document.createElementNS(SVG_NS, 'defs');
  const tones = Array.from({ length: PINE_TONES }, (_, i) => [
    String(i),
    `--map-tone-${i}`,
    '--map-tree',
  ]);
  tones.push(['hover', '--map-hover', '--map-tree-hover']);

  for (const [name, background, tree] of tones) {
    const pattern = document.createElementNS(SVG_NS, 'pattern');
    pattern.setAttribute('id', `pusynas-${name}`);
    pattern.setAttribute('width', '26');
    pattern.setAttribute('height', '26');
    pattern.setAttribute('patternUnits', 'userSpaceOnUse');

    const ground = document.createElementNS(SVG_NS, 'rect');
    ground.setAttribute('width', '26');
    ground.setAttribute('height', '26');
    ground.style.fill = `var(${background})`;

    const trees = document.createElementNS(SVG_NS, 'path');
    trees.setAttribute('d', PINE_TREES);
    trees.style.fill = `var(${tree})`;

    pattern.append(ground, trees);
    defs.append(pattern);
  }
  return defs;
}

/** Pakelia seniūnijos kopiją virš žemėlapio (arba nuleidžia, kai key = null). */
function liftDistrict(svg, key) {
  const lift = svg.querySelector('.h-map-lift');
  const outline = svg.querySelector('.h-map-outline');
  if (!key) {
    lift.classList.remove('is-up');
    outline.classList.remove('is-up');
    return;
  }
  lift.setAttribute('href', `#sen-${key}`);
  lift.classList.toggle('is-selected', key === selectedDistrict);
  // Pasirinktos seniūnijos punktyras kyla kartu su ja.
  outline.classList.toggle('is-up', key === selectedDistrict);
  replayClass(lift, 'is-up');
}

/**
 * Žemėlapio „susirinkimas“: kiekviena seniūnija atskrenda iš savo pusės (nuo centro į šoną)
 * ir atsistoja į vietą. Pavadinimai atsiranda pabaigoje.
 */
function assembleMap(svg) {
  if (prefersReducedMotion()) return;
  const [, , width, height] = MAP_VIEWBOX.split(' ').map(Number);
  const center = { x: width / 2, y: height / 2 };
  const paths = [...svg.querySelectorAll('.h-map-district')];

  paths.forEach((path, index) => {
    const box = path.getBBox();
    const dx = box.x + box.width / 2 - center.x;
    const dy = box.y + box.height / 2 - center.y;
    // Toliau nuo centro esančios seniūnijos atskrenda iš toliau.
    path.style.setProperty('--from-x', `${dx * 0.9}px`);
    path.style.setProperty('--from-y', `${dy * 0.9}px`);
    path.style.setProperty('--from-rot', `${(index % 2 ? 1 : -1) * (6 + (index % 5) * 3)}deg`);
    path.style.setProperty('--delay', `${index * 45}ms`);
    // Po susirinkimo per žemėlapį nuo centro nubėga geltona „banga“.
    path.style.setProperty('--wave', `${Math.round(Math.hypot(dx, dy) * 2.2)}ms`);
  });

  svg.classList.add('is-assembling');
  const total = paths.length * 45 + 900;
  setTimeout(() => {
    svg.classList.remove('is-assembling');
    svg.classList.add('is-assembled', 'is-wave');
    replayClass(svg.querySelector('.h-map-picked'), 'is-flash');
    setTimeout(() => svg.classList.remove('is-wave'), 1600);
  }, total);
}

function updateMap(lang) {
  const svg = document.querySelector('.h-map-svg');
  if (!svg) return;
  svg.setAttribute('aria-label', t('home.mapLabel', lang));
  svg.querySelectorAll('.h-map-district').forEach((path) => {
    const key = path.dataset.district;
    const selected = key === selectedDistrict;
    path.classList.toggle('is-selected', selected);
    path.setAttribute('aria-pressed', String(selected));
    path.setAttribute('aria-label', districtName(key, lang));
  });
  svg.querySelectorAll('.h-map-labels text').forEach((text) => {
    text.textContent = districtName(text.dataset.district, lang);
    // Pasirinktos seniūnijos mažą pavadinimą slepiame, nes ją rodo didelė lentelė.
    text.classList.toggle('is-hidden', text.dataset.district === selectedDistrict);
  });
  // Kontūrą ir didelį pavadinimą rodome tik tada, kai seniūnija pasirinkta (CSS klasė has-pick).
  svg.classList.toggle('has-pick', Boolean(selectedDistrict));
  if (!selectedDistrict) return;
  svg.querySelector('.h-map-outline').setAttribute('href', `#sen-${selectedDistrict}`);
  placePickedLabel(svg, lang);
}

/**
 * Padeda didelį pasirinktos seniūnijos pavadinimą ant žemėlapio (tamsi lentelė su baltu tekstu).
 * Didelėms seniūnijoms lentelė dedama ten, kur įprastas pavadinimas. Mažoms – virš jų su
 * rodyklyte žemyn, kad lentelė neuždengtų pačios seniūnijos.
 */
function placePickedLabel(svg, lang) {
  const { label, labelSize } = districtShapes.find((s) => s.id === selectedDistrict);
  const text = svg.querySelector('.h-map-picked text');
  const rect = svg.querySelector('.h-map-picked rect');
  const arrow = svg.querySelector('.h-map-picked path');
  // Kiekviena raidė – atskiras <tspan>, kad pavadinimas galėtų atsirasti raidė po raidės.
  const name = districtName(selectedDistrict, lang);
  text.replaceChildren(
    ...[...name].map((letter, index) => {
      const part = document.createElementNS(SVG_NS, 'tspan');
      part.textContent = letter;
      part.style.setProperty('--letter', String(index));
      return part;
    }),
  );

  const [x, y] = label;
  const isSmall = labelSize < 11;
  text.setAttribute('x', x);
  text.setAttribute('y', isSmall ? y - 24 : y);

  // Lentelės dydis pagal teksto ilgį.
  const textBox = text.getBBox();
  const pad = 6;
  rect.setAttribute('x', textBox.x - pad);
  rect.setAttribute('y', textBox.y - pad / 2);
  rect.setAttribute('width', textBox.width + pad * 2);
  rect.setAttribute('height', textBox.height + pad);
  rect.setAttribute('rx', 6);

  // Rodyklytė nuo lentelės apačios iki seniūnijos.
  const bottom = textBox.y + textBox.height + pad / 2;
  arrow.setAttribute(
    'd',
    isSmall ? `M${x - 6},${bottom - 1} L${x + 6},${bottom - 1} L${x},${y - 4} Z` : '',
  );
}

function selectDistrict(key) {
  if (!Object.hasOwn(districts, key)) return;
  selectedDistrict = key;
  const lang = getLang();
  updateMap(lang);
  renderDistrict(lang);
  replayClass(document.querySelector('.h-pick'), 'is-flash');
  replayClass(document.querySelector('.h-map-picked'), 'is-flash');
  replayClass(document.querySelector('.h-district'), 'is-flash');
}

// ---------- Seniūnijos veiklos ----------

/** Trumpas veiklų sąrašas juostoje prie žemėlapio: pavadinimas ir data. */
function renderPickList(items, lang) {
  const list = document.querySelector('[data-pick-list]');
  if (items.length === 0) {
    list.replaceChildren(el('li', 'h-pick-empty', t(emptyKey(), lang)));
    return;
  }
  list.replaceChildren(
    ...items.slice(0, CARDS_PER_DISTRICT).map((item, index) => {
      const li = el('li');
      const link = el('a', '', item.title[lang]);
      link.href = '#rajonas';
      li.append(link, el('span', '', formatDate(item.date, lang)));
      li.className = 'h-pop-in';
      li.style.setProperty('--i', String(index));
      return li;
    }),
  );
}

function createCard(item, lang) {
  const card = el('article', 'h-card');
  card.append(
    el('span', 'h-card-area', categories[item.category]?.[lang] ?? item.category),
    el('h3', 'h-card-title', item.title[lang]),
    el('p', '', item.organization),
  );

  const place = el('p', 'h-card-meta');
  place.append(
    icon('place'),
    el('span', '', `${districtName(item.district, lang)}, ${t('home.place', lang)}`),
  );
  const date = el('p', 'h-card-meta');
  date.append(icon('time'), el('span', '', formatDate(item.date, lang)));

  const foot = el('div', 'h-card-foot');
  foot.append(el('span', 'h-card-hours', `+${item.hours} ${t('home.hoursShort', lang)}`));
  const more = el('a', 'h-btn h-btn-dark h-btn-small', t('home.more', lang));
  more.href = searchUrl({ district: item.district });
  more.setAttribute('aria-label', `${t('home.moreLabel', lang)}: ${item.title[lang]}`);
  foot.append(more);

  card.append(place, date, foot);
  return card;
}

/** Juosta prie žemėlapio, kai seniūnija dar nepasirinkta: tik kvietimas paspausti žemėlapį. */
function renderPickPrompt(lang) {
  document.querySelector('[data-pick-label]').textContent = t('home.pickPrompt', lang);
  document.querySelector('[data-pick-name]').textContent = '';
  document.querySelector('[data-pick-count]').textContent = t('home.pickHint', lang);
  document.querySelector('[data-pick-list]').replaceChildren();
}

function renderDistrict(lang) {
  const hasPick = Boolean(selectedDistrict);
  // Be pasirinkimo – visos artimiausios veiklos, su pasirinkimu – tik tos seniūnijos.
  const filters = hasPick ? { district: selectedDistrict } : {};
  const items = filterOpportunities(opportunities, filters, lang);
  const count = countText(items.length, 'home.count', lang);
  const heading = hasPick ? districtName(selectedDistrict, lang) : t('home.upcoming', lang);
  document.querySelector('[data-district-name]').textContent = heading;
  document.querySelector('[data-district-count]').textContent = count;
  document.querySelector('.h-pick').classList.toggle('is-empty', !hasPick);

  if (hasPick) {
    // Ta pati informacija ir prie žemėlapio, kad būtų matyti iš karto.
    document.querySelector('[data-pick-label]').textContent = t('home.picked', lang);
    document.querySelector('[data-pick-name]').textContent = heading;
    document.querySelector('[data-pick-count]').textContent = count;
    renderPickList(items, lang);
  } else {
    renderPickPrompt(lang);
  }

  const list = document.querySelector('[data-district-list]');
  if (items.length === 0) {
    const empty = el('div', 'h-empty');
    const link = el('a', 'h-btn h-btn-dark', t('home.allOpportunities', lang));
    link.href = 'veiklos';
    empty.append(el('p', '', t(emptyKey(), lang)), link);
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(
    ...items.slice(0, CARDS_PER_DISTRICT).map((item, index) => {
      const card = createCard(item, lang);
      card.classList.add('h-pop-in');
      card.style.setProperty('--i', String(index));
      return card;
    }),
  );
}

// ---------- Kaip Voluntis padeda ----------

// Kiekvienos skilties punktų skaičius. Teksto raktai:
// home.help.<skiltis>.p1.title, .p1.text ir t. t. (src/js/messages/home.js).
const HELP_POINTS = { students: 3, teachers: 3, schools: 3, orgs: 3 };

// Lipduko ikona kiekvienai skilčiai (ikonos – src/js/layout.js ICONS).
const STICKER_ICONS = {
  students: 'student',
  teachers: 'teacher',
  schools: 'school',
  orgs: 'organization',
};

/**
 * Spygliuoto skritulio (žvaigždės) kontūras: `spikes` spyglių, kurių galai
 * siekia `outer`, o tarpai – `inner` spindulį. Centras – (50, 50).
 */
function starburstPath(spikes = 18, outer = 50, inner = 41) {
  const points = [];
  for (let i = 0; i < spikes * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI * i) / spikes - Math.PI / 2;
    points.push(
      `${(50 + radius * Math.cos(angle)).toFixed(1)} ${(50 + radius * Math.sin(angle)).toFixed(1)}`,
    );
  }
  return `M${points.join('L')}Z`;
}

/** Mažas dekoratyvus lipdukas: spygliuotas skritulys su ikona viduje. */
function createSticker(group) {
  const sticker = el('span', 'h-sticker');
  sticker.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG_NS, 'svg');
  shape.setAttribute('viewBox', '0 0 100 100');
  shape.setAttribute('class', 'h-sticker-shape');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', starburstPath());
  shape.append(path);
  sticker.append(shape, icon(STICKER_ICONS[group], 'h-icon h-sticker-icon'));
  return sticker;
}

/**
 * Užpildo skilčių punktų sąrašus (<ul data-help="students"> ir kt.): tik paantraštė ir tekstas.
 * Tekstus vėliau išverčia setupPage, todėl čia tik uždedame data-i18n.
 */
function buildHelpLists() {
  for (const list of document.querySelectorAll('[data-help]')) {
    const group = list.dataset.help;
    const items = [];
    for (let number = 1; number <= (HELP_POINTS[group] ?? 0); number++) {
      const title = el('h3', 'h-help-point-title');
      title.dataset.i18n = `home.help.${group}.p${number}.title`;
      const text = el('p', 'h-help-point-text');
      text.dataset.i18n = `home.help.${group}.p${number}.text`;
      const item = el('li', 'h-help-point');
      item.append(title, text);
      items.push(item);
    }
    list.replaceChildren(...items);
    // Lipdukas prie antraštės „Voluntis mokiniams“ ir pan.
    list.closest('.h-help')?.querySelector('.h-help-text')?.prepend(createSticker(group));
  }
}

// ---------- Viskas kartu ----------

// Mokinio erdvės žemėlapio puslapyje (mokinys/zemelapis.html) šių skilčių nėra – tada nieko nevyksta.
buildHelpLists();

// 2D rajonų žemėlapis su pasirinkimu yra tik mokinio erdvėje (mokinys/zemelapis.html).
// Pagrindiniame puslapyje jo nebėra – ten viršuje 3D maketas.
const mapBox = document.querySelector('[data-map]');

function render(lang) {
  if (!mapBox) return;
  updateMap(lang);
  renderDistrict(lang);
}

if (mapBox) {
  buildMap(mapBox);
  assembleMap(mapBox.querySelector('svg'));
  // Telefone ir kompiuteryje pavadinimo lentelės dydis skiriasi (CSS), todėl pasikeitus
  // ekrano pločiui ją padedame iš naujo.
  globalThis
    .matchMedia?.('(min-width: 600px)')
    .addEventListener('change', () => updateMap(getLang()));
}
setupPage({ page: 'map', render, mapCredit: true });

// 3D Vilniaus maketas viršuje (tik pagrindiniame puslapyje; mokinio žemėlapyje jo nėra).
const city = document.querySelector('[data-city]');
if (city) startCity(city, city.querySelector('[data-city-status]'));

// Kvietimą registruotis rodome tik tada, kai serveris patvirtina, kad niekas neprisijungęs.
getCurrentUser().then((user) => {
  for (const node of document.querySelectorAll('[data-guest-only]')) node.hidden = Boolean(user);
});
// Sekcijos ir jų dalys švelniai iškyla, kai nuslenki iki jų.
setupReveal([
  { selector: '.h-district-head' },
  { selector: '.h-photo' },
  { selector: '.h-help-text, .h-help-list' },
]);
if (mapBox) {
  // Kai šriftai įsikelia, teksto plotis pasikeičia, todėl pavadinimo lentelę perpiešiame.
  document.fonts?.ready.then(() => updateMap(getLang()));
  fetchPublicActivities().then((list) => {
    opportunities = list ?? [];
    renderDistrict(getLang());
  });
}
