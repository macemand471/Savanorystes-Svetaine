// Pagrindinio puslapio logika: žemėlapis, seniūnijos veiklos, bėganti eilutė,
// paieška, sritys, dažni klausimai ir kontaktų forma.
import '../styles/home.css';
import { opportunities } from '../data/opportunities.js';
import { districts, categories } from '../data/catalog.js';
import { districtShapes, MAP_VIEWBOX } from '../data/vilniusMap.js';
import { contacts } from '../data/contacts.js';
import { applyTranslations, countText, getLang, setLang, t } from './i18n.js';
import { catalogOptions, filterOpportunities, formatDate, searchUrl } from './filter.js';
import { validateContact } from './contact.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const FAQ_COUNT = 4;
const CARDS_PER_DISTRICT = 3;

// Pradžioje rodome seniūniją, kurioje yra artimiausia veikla.
let selectedDistrict = filterOpportunities(opportunities)[0]?.district ?? 'senamiestis';
let openFaq = -1;

/** Sukuria HTML elementą. Tekstas visada per textContent, kad nebūtų vykdomas kaip HTML. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Maža SVG ikona (vieta arba laikrodis). */
function icon(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'h-icon');
  svg.setAttribute('aria-hidden', 'true');
  const shapes =
    kind === 'place'
      ? [
          ['path', { d: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z' }],
          ['circle', { cx: 12, cy: 10, r: 2.4 }],
        ]
      : [
          ['circle', { cx: 12, cy: 12, r: 8 }],
          ['path', { d: 'M12 8v4l3 2' }],
        ];
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}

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

  for (const { id, d, label } of districtShapes) {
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
      text.dataset.district = id;
      labels.append(text);
    }
  }

  // Punktyrinis pasirinktos seniūnijos kontūras piešiamas virš visų kitų.
  const outline = document.createElementNS(SVG_NS, 'use');
  outline.setAttribute('class', 'h-map-outline');
  outline.setAttribute('aria-hidden', 'true');

  svg.append(shapes, outline, labels);
  container.replaceChildren(svg);

  svg.addEventListener('click', (event) => {
    const key = event.target.closest('[data-district]')?.dataset.district;
    if (key) selectDistrict(key);
  });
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
  });
  svg.querySelector('.h-map-outline').setAttribute('href', `#sen-${selectedDistrict}`);
}

function selectDistrict(key) {
  if (!Object.hasOwn(districts, key)) return;
  selectedDistrict = key;
  const lang = getLang();
  updateMap(lang);
  renderDistrict(lang);
}

// ---------- Seniūnijos veiklos ----------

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
  document.querySelector('[data-district-name]').textContent = districtName(selectedDistrict, lang);
  document.querySelector('[data-district-count]').textContent = countText(
    items.length,
    'home.count',
    lang,
  );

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

// ---------- Bėganti eilutė ----------

function renderTicker(lang) {
  const track = document.querySelector('[data-ticker]');
  const items = filterOpportunities(opportunities, {}, lang);
  const makeList = (hidden) => {
    const list = el('ul', 'h-ticker-list');
    if (hidden) list.setAttribute('aria-hidden', 'true');
    for (const item of items) {
      const li = el('li', '', `${districtName(item.district, lang)} · ${item.title[lang]}`);
      li.append(el('span', 'h-ticker-dot'));
      list.append(li);
    }
    return list;
  };
  // Du vienodi sąrašai vienas po kito: kai pirmas nuvažiuoja, antras užima jo vietą ir
  // animacija prasideda iš naujo nepastebimai. Antrą ekrano skaityklė praleidžia.
  track.replaceChildren(makeList(false), makeList(true));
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

// ---------- Dažni klausimai ----------

function renderFaq(lang) {
  const container = document.querySelector('[data-faq]');
  const items = [];
  for (let i = 0; i < FAQ_COUNT; i++) {
    const n = i + 1;
    const open = openFaq === i;
    const item = el('div', 'h-faq-item');
    const heading = el('h3');
    const button = el('button', 'h-faq-q');
    button.type = 'button';
    button.id = `faq-q${n}`;
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-controls', `faq-a${n}`);
    button.append(el('span', '', t(`home.faq${n}.q`, lang)));
    const sign = el('span', 'h-faq-sign', open ? '−' : '+');
    sign.setAttribute('aria-hidden', 'true');
    button.append(sign);
    button.addEventListener('click', () => {
      openFaq = open ? -1 : i;
      renderFaq(getLang());
      document.getElementById(`faq-q${n}`).focus();
    });
    heading.append(button);

    const answer = el('div', 'h-faq-a');
    answer.id = `faq-a${n}`;
    answer.hidden = !open;
    answer.append(el('p', '', t(`home.faq${n}.a`, lang)));
    item.append(heading, answer);
    items.push(item);
  }
  container.replaceChildren(...items);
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

// ---------- Apačia ----------

function renderContacts(lang) {
  const row = document.querySelector('[data-contacts]');
  const parts = [];
  const add = (labelKey, text, href) => {
    const item = el('span');
    item.append(el('strong', '', t(labelKey, lang)), ' ');
    const link = el('a', '', text);
    link.href = href;
    item.append(link);
    parts.push(item);
  };
  if (contacts.email) add('footer.email', contacts.email, `mailto:${contacts.email}`);
  if (contacts.phone)
    add('footer.phone', contacts.phone, `tel:${contacts.phone.replace(/\s/g, '')}`);
  if (contacts.social.label && contacts.social.url)
    add('footer.social', contacts.social.label, contacts.social.url);
  row.replaceChildren(...parts);
  row.hidden = parts.length === 0;
}

// ---------- Viskas kartu ----------

function render() {
  const lang = getLang();
  applyTranslations(document, lang);
  updateMap(lang);
  renderDistrict(lang);
  renderTicker(lang);
  fillDistrictSelect(lang);
  renderAreas(lang);
  renderFaq(lang);
  renderContacts(lang);
  // Jei forma rodė klaidas, išverčiame jas į naują kalbą.
  const form = document.querySelector('[data-contact]');
  if (form.querySelector('[aria-invalid=true]'))
    showErrors(form, validateContact(Object.fromEntries(new FormData(form))), lang);
}

// Judančios eilutės stabdymas ir paleidimas
document.querySelector('[data-ticker-pause]').addEventListener('click', (event) => {
  const button = event.currentTarget;
  const paused = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(paused));
  document.querySelector('.h-ticker').classList.toggle('is-paused', paused);
});

buildMap(document.querySelector('[data-map]'));
setupSearch();
setupContact();
document.querySelector('[data-year]').textContent = String(new Date().getFullYear());
document.querySelector('[data-lang-toggle]').addEventListener('click', () => {
  setLang(getLang() === 'lt' ? 'en' : 'lt');
  render();
});
render();
