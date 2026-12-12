// Mokinio 3D Vilniaus žemėlapis (/mokinys/zemelapis).
// Kiekviena veikla – smeigtukas tikroje vietoje (organizacija ją pažymi kurdama veiklą).
// Paspaudus smeigtuką kamera priskrenda prie vietos ir atsiranda veiklos bilietas su „Registruotis“.
// Kol tikrų veiklų nėra, rodome pavyzdines (src/data/sampleMapActivities.js).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/tickets.css';
import '../styles/studentMap.css';
import { categories } from '../data/catalog.js';
import { sampleMapActivities } from '../data/sampleMapActivities.js';
import { countText, getLang, t } from './i18n.js';
import { el, getCurrentUser, setupPage, todayIso } from './layout.js';
import { prefersReducedMotion } from './motion.js';
import { createTicket } from './ticket.js';
import { fetchPublicActivities } from './publicActivities.js';
import {
  changeSignup,
  fetchMyActivities,
  signupState,
  upcomingRegisteredIds,
} from './studentSignup.js';
import { Marker, createCityMap, showWholeCity } from './cityMap.js';
import {
  activityPosition,
  clusterPoints,
  filterByCategories,
  sampleToActivity,
} from './mapActivities.js';

const main = document.querySelector('main');
const mapBox = document.querySelector('[data-city-map]');
const panel = document.querySelector('[data-map-panel]');

// Būsena
let map = null; // MapLibre žemėlapis (kai įsikelia)
let activities = []; // visos veiklos (tikros arba pavyzdinės)
let usingSamples = false;
let selectedCategories = []; // pasirinktos sritys (tuščia – visos)
let openItem = null; // kurios veiklos bilietas atidarytas
let user = null;
let registeredIds = new Set();
let panelNote = ''; // pranešimo po bilietu raktas
let markers = []; // dabar žemėlapyje esantys smeigtukai ir burbulai

const lang = () => getLang();

// ---------- Smeigtukai ----------

/** Smeigtukas – tikras mygtukas, todėl veikia ir su klaviatūra (Tab + Enter). */
function pinButton(item, language) {
  const button = el('button', `sm-pin sm-cat-${item.category}`);
  button.type = 'button';
  button.setAttribute('aria-label', `${item.title[language]}, ${item.address}`);
  button.setAttribute('aria-pressed', String(openItem?.id === item.id));
  button.innerHTML =
    '<svg viewBox="0 0 32 42" aria-hidden="true"><path class="sm-pin-body" d="M16 41C6 27 2 21 2 15a14 14 0 0 1 28 0c0 6-4 12-14 26Z"/><circle class="sm-pin-dot" cx="16" cy="15" r="5.5"/></svg>';
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    openActivity(item);
  });
  return button;
}

/** Burbulas su skaičiumi, kai kelios veiklos ekrane per arti. Paspaudus – priartiname. */
function clusterButton(group, language) {
  const button = el('button', 'sm-cluster', String(group.items.length));
  button.type = 'button';
  button.setAttribute('aria-label', countText(group.items.length, 'smap.clusterLabel', language));
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    const point = map.unproject([group.x, group.y]);
    map.easeTo({
      center: point,
      zoom: map.getZoom() + 2,
      duration: prefersReducedMotion() ? 0 : 900,
    });
  });
  return button;
}

/** Veiklos, kurias dabar rodome (pagal pasirinktas sritis) ir kurių vieta žinoma. */
function visibleActivities() {
  return filterByCategories(activities, selectedCategories)
    .map((item) => ({ item, position: activityPosition(item) }))
    .filter((entry) => entry.position !== null);
}

/** Perpiešia smeigtukus: arti esančius sujungia į burbulus (priklauso nuo priartinimo). */
function renderMarkers() {
  if (!map) return;
  const language = lang();
  for (const marker of markers) marker.remove();
  const points = visibleActivities().map(({ item, position }) => {
    const { x, y } = map.project(position);
    return { item, x, y, position };
  });
  // Atidarytą veiklą rodome atskirai, kad ji niekada nepasislėptų burbule.
  const groups = clusterPoints(points.filter((p) => p.item.id !== openItem?.id));
  const open = points.find((p) => p.item.id === openItem?.id);
  if (open) groups.push({ items: [open.item], x: open.x, y: open.y });

  markers = groups.map((group) => {
    if (group.items.length === 1) {
      const item = group.items[0];
      const element = pinButton(item, language);
      return new Marker({ element, anchor: 'bottom' }).setLngLat(activityPosition(item)).addTo(map);
    }
    const element = clusterButton(group, language);
    return new Marker({ element }).setLngLat(map.unproject([group.x, group.y])).addTo(map);
  });
  document.querySelector('[data-map-count]').textContent = countText(
    points.length,
    'smap.count',
    language,
  );
}

// ---------- Bilietas ----------

/** Paspaudus smeigtuką: kamera priskrenda prie vietos, atsiranda bilietas. */
function openActivity(item) {
  openItem = item;
  panelNote = '';
  renderPanel(lang());
  renderMarkers();
  const desktop = globalThis.matchMedia?.('(min-width: 900px)').matches;
  // Bilietas uždengia dalį žemėlapio (kompiuteryje – dešinę, telefone – apačią),
  // todėl vietą rodome likusios dalies viduryje.
  const padding = desktop
    ? { top: 0, bottom: 0, left: 0, right: panel.offsetWidth + 40 }
    : { top: 120, bottom: panel.offsetHeight, left: 0, right: 0 };
  // Telefone parodome visą žemėlapį (jei puslapis buvo pastumtas), kad matytųsi ir vieta, ir bilietas.
  if (!desktop) {
    mapBox.parentElement.scrollIntoView({
      block: 'end',
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  }
  map.flyTo({
    center: activityPosition(item),
    zoom: 15.4,
    pitch: 62,
    bearing: map.getBearing() - 25,
    padding,
    duration: prefersReducedMotion() ? 0 : 2400,
    essential: false, // jei naršyklėje išjungtos animacijos – peršoka iš karto
  });
}

function closePanel() {
  const item = openItem;
  openItem = null;
  renderPanel(lang());
  renderMarkers();
  if (map) {
    showWholeCity(map, {
      padding: { top: 0, bottom: 0, left: 0, right: 0 },
      duration: prefersReducedMotion() ? 0 : 1800,
    });
  }
  // Grąžiname fokusą į tos veiklos smeigtuką, kad klaviatūros naudotojas nepasiklystų.
  if (item) mapBox.querySelector('.sm-pin[aria-pressed]')?.focus();
}

/** Pranešimas po bilietu pagal tai, ką mokinys gali daryti. */
const NOTE_KEYS = {
  other: 'signup.noteOther',
  needsConsent: 'signup.needsConsent',
  needsClass: 'signup.needsClass',
  registered: 'signup.noteRegistered',
  full: 'signup.full',
  open: 'signup.noteOpen',
};

/** Paspaudus „Registruotis“ ant bilieto: užsirašome arba atsisakome (tikrina serveris). */
async function onRegister(item, button) {
  if (item.sample) {
    panelNote = 'smap.sampleNote';
    renderPanel(lang());
    return;
  }
  const mode = signupState(item, user, registeredIds);
  if (mode !== 'open' && mode !== 'registered') {
    panelNote = NOTE_KEYS[mode] ?? 'signup.failed';
    renderPanel(lang());
    return;
  }
  const action = mode === 'registered' ? 'cancel' : 'register';
  button.disabled = true;
  button.classList.add('is-loading');
  const result = await changeSignup(item.id, action);
  if (result.ok) {
    if (action === 'register') registeredIds.add(item.id);
    else registeredIds.delete(item.id);
    item.spotsLeft = result.spotsLeft;
    panelNote = action === 'register' ? 'signup.done' : 'signup.cancelled';
  } else {
    panelNote = result.error;
  }
  renderPanel(lang());
  panel.querySelector('.v-register')?.focus();
}

function renderPanel(language) {
  panel.hidden = openItem === null;
  if (!openItem) return;
  const registered = registeredIds.has(openItem.id);
  const ticket = createTicket(openItem, language, { registered, onRegister });
  ticket.classList.add('sm-ticket');
  // Užsirašiusiam mygtukas leidžia atsisakyti.
  if (registered) {
    const button = ticket.querySelector('.v-register');
    button.textContent = t('signup.cancel', language);
    button.setAttribute('aria-label', `${button.textContent}: ${openItem.title[language]}`);
  }
  panel.querySelector('[data-panel-ticket]').replaceChildren(ticket);
  const mode = openItem.sample ? 'sample' : signupState(openItem, user, registeredIds);
  const key = panelNote || (mode === 'sample' ? 'smap.sampleNote' : NOTE_KEYS[mode]);
  panel.querySelector('[data-panel-note]').textContent = key ? t(key, language) : '';
}

// ---------- Sričių filtras ----------

function renderFilters(language) {
  const box = document.querySelector('[data-map-filters]');
  box.replaceChildren(
    ...Object.entries(categories).map(([key, names]) => {
      const chip = el('button', `sm-chip sm-cat-${key}`);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(selectedCategories.includes(key)));
      chip.append(el('span', 'sm-chip-dot'), el('span', '', names[language]));
      chip.addEventListener('click', () => {
        selectedCategories = selectedCategories.includes(key)
          ? selectedCategories.filter((c) => c !== key)
          : [...selectedCategories, key];
        // Jei atidaryta veikla nebeatitinka filtro – bilietą uždarome.
        if (
          openItem &&
          selectedCategories.length &&
          !selectedCategories.includes(openItem.category)
        ) {
          closePanel();
        }
        renderFilters(lang());
        renderMarkers();
      });
      return chip;
    }),
  );
}

// ---------- Viskas kartu ----------

function render(language) {
  document.title = t('smap.pageTitle', language);
  renderFilters(language);
  renderPanel(language);
  renderMarkers();
  document.querySelector('[data-map-demo]').hidden = !usingSamples;
}

/** Žemėlapis piešiamas tik tada, kai turinys matomas (kol tikrinamas prisijungimas, jis paslėptas). */
function whenVisible(element) {
  if (!element.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (element.hidden) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(element, { attributes: true, attributeFilter: ['hidden'] });
  });
}

async function startMap() {
  const status = document.querySelector('[data-map-status]');
  status.hidden = false;
  status.textContent = t('smap.loading', lang());
  try {
    await whenVisible(main);
    map = await createCityMap(mapBox);
    status.hidden = true;
    // Smeigtukų burbulai priklauso nuo priartinimo, todėl perskaičiuojame, kai žemėlapis sustoja.
    map.on('moveend', renderMarkers);
    renderMarkers();
  } catch {
    status.textContent = t('smap.noMap', lang());
  }
}

panel.querySelector('[data-panel-close]').addEventListener('click', closePanel);
panel.querySelector('[data-panel-back]').addEventListener('click', closePanel);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && openItem) closePanel();
});

setupPage({ page: 'map', render, mapCredit: true });
startMap();

fetchPublicActivities().then((list) => {
  usingSamples = !list || list.length === 0;
  activities = usingSamples
    ? sampleMapActivities.map((sample) => sampleToActivity(sample, todayIso()))
    : list;
  render(lang());
});

// Prisijungusiam mokiniui pažymime veiklas, į kurias jis jau užsirašęs.
getCurrentUser().then(async (current) => {
  user = current;
  if (user?.role !== 'student') return;
  registeredIds = upcomingRegisteredIds(await fetchMyActivities());
  renderPanel(lang());
});
