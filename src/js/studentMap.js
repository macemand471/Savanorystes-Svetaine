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
import { el, getCurrentUser, icon, setupPage, todayIso } from './layout.js';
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
  activityFeatures,
  activityPosition,
  categoryMix,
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
const SOURCE = 'activities'; // žemėlapio duomenų šaltinis su veiklų taškais
let markers = new Map(); // žemėlapyje esantys smeigtukai ir burbulai (raktas -> Marker)
let openMarker = null; // atidarytos veiklos smeigtukas (niekada nepatenka į burbulą)

const lang = () => getLang();

// ---------- Smeigtukai ----------
// Veiklas į burbulus grupuoja pats MapLibre (pagal vietą žemėlapyje, ne pagal ekraną), todėl
// slenkant ar sukant žemėlapį burbulai nesikeičia ir nešokinėja – pasikeičia tik priartinus ar atitolinus.
// Smeigtukai ir burbulai – HTML mygtukai, todėl veikia ir su klaviatūra (Tab + Enter).

/** Smeigtukas: apskritimas su srities ikona ir „kojele“, kuri rodo tikslią vietą. */
function pinButton(item, language) {
  const button = el('button', `sm-pin sm-cat-${item.category}`);
  button.type = 'button';
  button.setAttribute('aria-label', `${item.title[language]}, ${item.address}`);
  button.setAttribute('aria-pressed', String(openItem?.id === item.id));
  button.dataset.id = String(item.id);
  const head = el('span', 'sm-pin-head');
  head.append(icon(`area-${item.category}`, 'sm-pin-icon'));
  button.append(head);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    openActivity(item);
  });
  return button;
}

/** Burbulas su skaičiumi; spalvotas žiedas rodo, kokių sričių veiklos jame. Paspaudus – priartiname. */
function clusterButton(properties, coordinates, language) {
  const count = properties.point_count;
  const button = el('button', 'sm-cluster');
  button.type = 'button';
  button.setAttribute('aria-label', countText(count, 'smap.clusterLabel', language));
  button.style.setProperty('--mix', categoryMix(properties));
  button.style.setProperty('--size', `${Math.min(64, 44 + count * 2)}px`);
  button.append(el('span', 'sm-cluster-count', String(count)));
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    const zoom = await map.getSource(SOURCE).getClusterExpansionZoom(properties.cluster_id);
    map.easeTo({
      center: coordinates,
      zoom: Math.min(zoom + 0.3, 17),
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

/** Naujas žymeklis žemėlapyje (subpixelPositioning – kad slenkant nevirpėtų po pikselį). */
function addMarker(element, position, anchor) {
  return new Marker({ element, anchor, subpixelPositioning: true }).setLngLat(position).addTo(map);
}

/**
 * Suderina HTML žymeklius su tuo, ką MapLibre dabar rodo (burbulai ar pavienės veiklos).
 * Jau esami žymekliai paliekami vietoje – kuriami tik nauji, todėl niekas nemirkčioja.
 */
function syncMarkers() {
  if (!map?.getSource(SOURCE) || !map.isSourceLoaded(SOURCE)) return;
  const language = lang();
  const byId = new Map(activities.map((item) => [String(item.id), item]));
  const seen = new Set();
  for (const feature of map.querySourceFeatures(SOURCE)) {
    const props = feature.properties;
    const key = props.cluster ? `c${props.cluster_id}` : `a${props.id}`;
    if (seen.has(key)) continue; // tas pats taškas gali būti keliose plytelėse
    seen.add(key);
    if (markers.has(key)) continue;
    const position = feature.geometry.coordinates;
    if (props.cluster) {
      markers.set(key, addMarker(clusterButton(props, position, language), position, 'center'));
    } else if (byId.has(props.id)) {
      const item = byId.get(props.id);
      markers.set(key, addMarker(pinButton(item, language), activityPosition(item), 'bottom'));
    }
  }
  for (const [key, marker] of markers) {
    if (seen.has(key)) continue;
    marker.remove();
    markers.delete(key);
  }
}

/** Pašalina visus žymeklius (pvz. pasikeitus kalbai ar filtrui) – syncMarkers juos sukurs iš naujo. */
function clearMarkers() {
  for (const marker of markers.values()) marker.remove();
  markers = new Map();
  openMarker?.remove();
  openMarker = null;
}

/** Perduoda veiklas žemėlapiui ir perpiešia žymeklius (pasikeitus filtrui, kalbai ar atidarytai veiklai). */
function renderMarkers() {
  const language = lang();
  const visible = visibleActivities();
  document.querySelector('[data-map-count]').textContent = countText(
    visible.length,
    'smap.count',
    language,
  );
  if (!map) return;
  clearMarkers();
  // Atidaryta veikla rodoma atskirai, kad niekada nepasislėptų burbule.
  const others = visible.filter(({ item }) => item.id !== openItem?.id);
  const data = { type: 'FeatureCollection', features: activityFeatures(others) };
  const source = map.getSource(SOURCE);
  if (source) source.setData(data);
  else addActivitySource(data);
  const open = visible.find(({ item }) => item.id === openItem?.id);
  if (open) openMarker = addMarker(pinButton(open.item, language), open.position, 'bottom');
  syncMarkers();
}

/** Veiklų šaltinis su burbulais. Kiekvienam burbului suskaičiuojame, kiek jame kurios srities veiklų. */
function addActivitySource(data) {
  map.addSource(SOURCE, {
    type: 'geojson',
    data,
    cluster: true,
    clusterRadius: 40,
    clusterMaxZoom: 16,
    clusterProperties: Object.fromEntries(
      Object.keys(categories).map((key) => [
        key,
        ['+', ['case', ['==', ['get', 'category'], key], 1, 0]],
      ]),
    ),
  });
  // Nematomas sluoksnis: be jo MapLibre šaltinio neįkeltų ir taškų negautume.
  map.addLayer({
    id: 'activities-hidden',
    type: 'circle',
    source: SOURCE,
    paint: { 'circle-radius': 0, 'circle-opacity': 0 },
  });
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
  if (item) mapBox.querySelector(`.sm-pin[data-id="${CSS.escape(String(item.id))}"]`)?.focus();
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
    // Burbulus MapLibre perskaičiuoja priartinant – tada suderiname ir HTML žymeklius.
    map.on('render', syncMarkers);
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
