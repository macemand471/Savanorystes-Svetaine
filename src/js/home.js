// Pagrindinio puslapio logika: žemėlapis, seniūnijos veiklos,
// paieška, sritys, dažni klausimai ir kontaktų forma.
import '../styles/base.css';
import '../styles/home.css';
import { opportunities } from '../data/opportunities.js';
import { districts, categories } from '../data/catalog.js';
import { districtShapes, MAP_VIEWBOX } from '../data/vilniusMap.js';
import { countText, getLang, t } from './i18n.js';
import { el, icon, setupFaq, setupPage } from './layout.js';
import { catalogOptions, filterOpportunities, formatDate, searchUrl } from './filter.js';
import { validateContact } from './contact.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FAQ_COUNT = 5;
const CARDS_PER_DISTRICT = 3;

// Pradžioje rodome seniūniją, kurioje yra artimiausia veikla.
let selectedDistrict = filterOpportunities(opportunities)[0]?.district ?? 'senamiestis';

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

  for (const { id, d, label, labelSize } of districtShapes) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('id', `sen-${id}`);
    path.setAttribute('class', 'h-map-district');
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
  }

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

  svg.append(shapes, outline, labels, picked);
  container.replaceChildren(svg);

  svg.addEventListener('click', (event) => {
    const key = event.target.closest('[data-district]')?.dataset.district;
    if (key) selectDistrict(key);
  });
  // Užvedus pelę ar fokusą ant seniūnijos, paryškinamas ir jos pavadinimas.
  const setHover = (event, on) => {
    const key = event.target.dataset?.district;
    if (key) labels.querySelector(`[data-district="${key}"]`)?.classList.toggle('is-hover', on);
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
  text.textContent = districtName(selectedDistrict, lang);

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
  flash(document.querySelector('.h-pick'));
  flash(document.querySelector('.h-map-picked'));
  flash(document.querySelector('.h-district'));
}

/** Trumpai paryškina elementą, kad būtų matyti, jog jis pasikeitė. */
function flash(element) {
  element.classList.remove('is-flash');
  void element.offsetWidth; // priverčia naršyklę iš naujo paleisti animaciją
  element.classList.add('is-flash');
}

// ---------- Seniūnijos veiklos ----------

/** Trumpas veiklų sąrašas juostoje prie žemėlapio: pavadinimas ir data. */
function renderPickList(items, lang) {
  const list = document.querySelector('[data-pick-list]');
  if (items.length === 0) {
    list.replaceChildren(el('li', 'h-pick-empty', t('home.districtEmpty', lang)));
    return;
  }
  list.replaceChildren(
    ...items.slice(0, CARDS_PER_DISTRICT).map((item) => {
      const li = el('li');
      const link = el('a', '', item.title[lang]);
      link.href = '#rajonas';
      li.append(link, el('span', '', formatDate(item.date, lang)));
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

function renderDistrict(lang) {
  const items = filterOpportunities(opportunities, { district: selectedDistrict }, lang);
  const name = districtName(selectedDistrict, lang);
  const count = countText(items.length, 'home.count', lang);
  document.querySelector('[data-district-name]').textContent = name;
  document.querySelector('[data-district-count]').textContent = count;
  // Ta pati informacija ir prie žemėlapio, kad būtų matyti iš karto.
  document.querySelector('[data-pick-name]').textContent = name;
  document.querySelector('[data-pick-count]').textContent = count;
  renderPickList(items, lang);

  const list = document.querySelector('[data-district-list]');
  if (items.length === 0) {
    const empty = el('div', 'h-empty');
    const link = el('a', 'h-btn h-btn-dark', t('home.allOpportunities', lang));
    link.href = 'veiklos';
    empty.append(el('p', '', t('home.districtEmpty', lang)), link);
    list.replaceChildren(empty);
    return;
  }
  list.replaceChildren(...items.slice(0, CARDS_PER_DISTRICT).map((item) => createCard(item, lang)));
}

// ---------- Paieška ----------

function fillDistrictSelect(lang) {
  const select = document.querySelector('[data-search] select[name=district]');
  const value = select.value;
  const first = select.options[0];
  select.replaceChildren(
    first,
    ...catalogOptions(districts, lang).map(([key, name]) => new Option(name, key)),
  );
  select.value = value;
}

function setupSearch() {
  const form = document.querySelector('[data-search]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const { query, district } = Object.fromEntries(new FormData(form));
    location.href = searchUrl({ query, district });
  });
}

// ---------- Sritys ----------

function renderAreas(lang) {
  const list = document.querySelector('[data-areas]');
  list.replaceChildren(
    ...Object.entries(categories).map(([key, names]) => {
      const li = el('li', 'h-area');
      li.dataset.category = key;
      const text = el('div');
      text.append(el('strong', '', names[lang]), el('span', '', t(`home.area.${key}`, lang)));
      li.append(el('span', 'h-area-dot'), text);
      return li;
    }),
  );
}

// ---------- Kontaktų forma ----------

function showErrors(form, errors, lang) {
  for (const field of ['name', 'email', 'message']) {
    const input = form.elements[field];
    const message = errors[field] ? t(errors[field], lang) : '';
    document.getElementById(`klaida-${field}`).textContent = message;
    input.setAttribute('aria-invalid', String(Boolean(errors[field])));
  }
}

function setupContact() {
  const form = document.querySelector('[data-contact]');
  const status = document.querySelector('[data-contact-status]');
  const button = form.querySelector('button[type=submit]');
  let sending = false;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (sending) return; // apsauga nuo dvigubo paspaudimo
    const lang = getLang();
    const errors = validateContact(Object.fromEntries(new FormData(form)));
    showErrors(form, errors, lang);
    status.textContent = '';
    const firstError = Object.keys(errors)[0];
    if (firstError) {
      form.elements[firstError].focus();
      return;
    }

    sending = true;
    button.disabled = true;
    // Serverio dar nėra, todėl žinutė niekur nesiunčiama. Sąžiningai tai ir parašome.
    status.textContent = t('contact.notConnected', lang);
    form.reset();
    sending = false;
    button.disabled = false;
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'home.faq', FAQ_COUNT);

function render(lang) {
  updateMap(lang);
  renderDistrict(lang);
  fillDistrictSelect(lang);
  renderAreas(lang);
  renderFaq(lang);
  // Jei forma rodė klaidas, išverčiame jas į naują kalbą.
  const form = document.querySelector('[data-contact]');
  if (form.querySelector('[aria-invalid=true]'))
    showErrors(form, validateContact(Object.fromEntries(new FormData(form))), lang);
}

const mapBox = document.querySelector('[data-map]');
buildMap(mapBox);
// Telefone žemėlapis platesnis už ekraną, todėl pradžioje parodome jo vidurį.
mapBox.scrollLeft = (mapBox.scrollWidth - mapBox.clientWidth) / 2;
setupSearch();
setupContact();
setupPage({ page: 'map', render, mapCredit: true });
// Kai šriftai įsikelia, teksto plotis pasikeičia, todėl pavadinimo lentelę perpiešiame.
document.fonts?.ready.then(() => updateMap(getLang()));
