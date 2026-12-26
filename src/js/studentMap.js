// Mokinio 3D Vilniaus žemėlapis (/mokinys/zemelapis).
// Kiekviena veikla – bilietėlis tikroje vietoje (organizacija ją pažymi kurdama veiklą), kelios arti
// viena kitos – bilietų juostelė. Paspaudus bilietėlį kamera priskrenda prie vietos ir atsiranda
// veiklos bilietas su mygtuku „Užsirašyti“.
// Kol tikrų veiklų nėra, žemėlapis tuščias ir parašyta „Kol kas veiklų nėra“ (kaip sąraše „Veiklos“).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/tickets.css';
import '../styles/studentMap.css';
import { categories } from '../data/catalog.js';
import { countText, getLang, t } from './i18n.js';
import { el, getCurrentUser, icon, setupPage } from './layout.js';
import { prefersReducedMotion } from './motion.js';
import { createTicket, hoursText, shortDate } from './ticket.js';
import { shareWithStatus } from './share.js';
import { fetchPublicActivities } from './publicActivities.js';
import {
  changeSignup,
  fetchMyActivities,
  signupState,
  upcomingRegisteredIds,
} from './studentSignup.js';
import { Marker, createCityMap, showStartView, showWholeCity } from './cityMap.js';
import {
  activityFeatures,
  activityPosition,
  categoriesIn,
  filterByCategories,
} from './mapActivities.js';

const main = document.querySelector('main');
const mapBox = document.querySelector('[data-city-map]');
const panel = document.querySelector('[data-map-panel]');

// Būsena
let map = null; // MapLibre žemėlapis (kai įsikelia)
let activities = []; // visos paskelbtos veiklos
let selectedCategories = []; // pasirinktos sritys (tuščia – visos)
let openItem = null; // kurios veiklos bilietas atidarytas
let user = null;
let registeredIds = new Set();
let panelNote = ''; // pranešimo po bilietu raktas
const SOURCE = 'activities'; // žemėlapio duomenų šaltinis su veiklų taškais
let markers = new Map(); // esantys bilietėliai ir juostelės (raktas -> Marker)
let openMarker = null; // atidarytos veiklos bilietėlis (niekada nepatenka į juostelę)
const shownBefore = new Set(); // jau matyti prieš perpiešiant – jų iš naujo neanimuojame
let tornFrom = null; // kur ką tik suplyšo juostelė: iš ten išskrenda atskiri bilietėliai

const lang = () => getLang();

// ---------- Bilietėliai ir juostelės ----------
// Veiklas į juosteles grupuoja pats MapLibre (pagal vietą žemėlapyje, ne pagal ekraną), todėl
// slenkant ar sukant žemėlapį jos nesikeičia ir nešokinėja – pasikeičia tik priartinus ar atitolinus.
// Bilietėliai ir juostelės – HTML mygtukai, todėl veikia ir su klaviatūra (Tab + Enter).

/** Vienos veiklos bilietėlis: srities ikona, valandos ir data. Smaigalys rodo tikslią vietą. */
function pinButton(item, language) {
  const hours = hoursText(item.hours, language);
  const date = shortDate(item.date, language);
  const button = el('button', `sm-pin sm-cat-${item.category}`);
  button.type = 'button';
  button.setAttribute('aria-label', `${item.title[language]}, ${hours} ${date}, ${item.address}`);
  button.setAttribute('aria-pressed', String(openItem?.id === item.id));
  button.dataset.id = String(item.id);
  const stub = el('span', 'sm-pin-stub');
  stub.append(icon(`area-${item.category}`, 'sm-pin-icon'));
  const text = el('span', 'sm-pin-text');
  text.append(el('span', 'sm-pin-hours', hours), el('span', 'sm-pin-date', date));
  const head = el('span', 'sm-pin-head');
  head.append(stub, text);
  button.append(head);
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    openActivity(item);
  });
  return button;
}

/** Bilietų juostelė: veiklų skaičius ir po bilietėlį kiekvienai sričiai. Paspaudus suplyšta ir priartina. */
function clusterButton(properties, coordinates, language) {
  const count = properties.point_count;
  const areas = categoriesIn(properties);
  const button = el('button', 'sm-cluster');
  button.type = 'button';
  button.setAttribute('aria-label', countText(count, 'smap.clusterLabel', language));
  button.style.setProperty('--parts', areas.length);
  button.append(el('span', 'sm-cluster-count', String(count)));
  areas.forEach((area, index) => {
    const part = el('span', `sm-cluster-part sm-cat-${area}`);
    part.style.setProperty('--index', index);
    part.append(icon(`area-${area}`, 'sm-pin-icon'));
    button.append(part);
  });
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    const zoom = await map.getSource(SOURCE).getClusterExpansionZoom(properties.cluster_id);
    button.classList.add('is-torn');
    tornFrom = coordinates;
    map.easeTo({
      center: coordinates,
      zoom: Math.min(zoom + 0.3, 17),
      duration: prefersReducedMotion() ? 0 : 1000,
    });
    // „idle“, o ne „moveend“: lėtame telefone atskiri bilietėliai atsiranda jau sustojus kamerai.
    // Jei juostelė vis dar čia (pvz. priartinimą sustabdė pirštu), vėl ją sujungiame.
    map.once('idle', () => {
      tornFrom = null;
      button.classList.remove('is-torn');
    });
  });
  return button;
}

// Toliau nuo suplyšusios juostelės (pikseliais) esantys bilietėliai atsiranda įprastai.
const TORN_RADIUS = 260;

/**
 * Parenka, kaip žymeklis atsiranda: jau matytas – be animacijos, iš suplyšusios juostelės – išskrenda
 * iš jos vietos, kiti – susidėlioja iš eilės nuo kairės. Pačios animacijos – studentMap.css.
 */
function animateIn(element, position, signature) {
  if (shownBefore.delete(signature)) return;
  const point = map.project(position);
  if (tornFrom) {
    const from = map.project(tornFrom);
    const [dx, dy] = [from.x - point.x, from.y - point.y];
    if (Math.hypot(dx, dy) < TORN_RADIUS) {
      // Ne nuo pat vidurio: suplyšę bilietėliai tuo metu jau būna šiek tiek išsiskyrę.
      element.style.setProperty('--from-x', `${dx * 0.4}px`);
      element.style.setProperty('--from-y', `${dy * 0.4}px`);
      element.classList.add('is-split');
      return;
    }
  }
  const share = Math.min(1, Math.max(0, point.x / map.getContainer().clientWidth));
  element.style.setProperty('--delay', `${(share * 0.4).toFixed(2)}s`);
  element.classList.add('is-new');
}

/** Juostelę po perpiešimo atpažįstame iš vietos ir skaičiaus (MapLibre grupių ID keičiasi). */
const clusterSignature = (count, [lng, lat]) => `${count}:${lng.toFixed(4)},${lat.toFixed(4)}`;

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
 * Suderina HTML žymeklius su tuo, ką MapLibre dabar rodo (juostelės ar pavienės veiklos).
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
      const button = clusterButton(props, position, language);
      button.dataset.signature = clusterSignature(props.point_count, position);
      animateIn(button, position, button.dataset.signature);
      markers.set(key, addMarker(button, position, 'center'));
    } else if (byId.has(props.id)) {
      const item = byId.get(props.id);
      const button = pinButton(item, language);
      button.dataset.signature = key;
      animateIn(button, position, key);
      markers.set(key, addMarker(button, activityPosition(item), 'bottom'));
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
  // Įsimename, kas buvo matoma: atidarius bilietą ar pakeitus kalbą tie patys neturi atsirasti iš naujo.
  for (const marker of markers.values()) shownBefore.add(marker.getElement().dataset.signature);
  if (openMarker) shownBefore.add(`a${openMarker.getElement().dataset.id}`);
  for (const marker of markers.values()) marker.remove();
  markers = new Map();
  openMarker?.remove();
  openMarker = null;
}

/** Perduoda veiklas žemėlapiui ir perpiešia žymeklius (pasikeitus filtrui, kalbai ar atidarytai veiklai). */
function renderMarkers() {
  const language = lang();
  const visible = visibleActivities();
  // Kol nė vienos veiklos nepaskelbta – aiškiai parašome, kad jų dar nėra.
  document.querySelector('[data-map-count]').textContent =
    activities.length === 0
      ? t('smap.empty', language)
      : countText(visible.length, 'smap.count', language);
  if (!map) return;
  clearMarkers();
  // Atidaryta veikla rodoma atskirai, kad niekada nepasislėptų juostelėje.
  const others = visible.filter(({ item }) => item.id !== openItem?.id);
  const data = { type: 'FeatureCollection', features: activityFeatures(others) };
  const source = map.getSource(SOURCE);
  if (source) source.setData(data);
  else addActivitySource(data);
  const open = visible.find(({ item }) => item.id === openItem?.id);
  if (open) openMarker = addMarker(pinButton(open.item, language), open.position, 'bottom');
  syncMarkers();
}

/** Veiklų šaltinis su grupėmis. Kiekvienai grupei suskaičiuojame, kiek joje kurios srities veiklų. */
function addActivitySource(data) {
  map.addSource(SOURCE, {
    type: 'geojson',
    data,
    cluster: true,
    clusterRadius: 70, // bilietėliai platūs: arti esantys sujungiami, kad neuždengtų vienas kito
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

/** Paspaudus bilietėlį: kamera priskrenda prie vietos, atsiranda bilietas. */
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
  // Grąžiname fokusą į tos veiklos bilietėlį, kad klaviatūros naudotojas nepasiklystų.
  if (item) mapBox.querySelector(`.sm-pin[data-id="${CSS.escape(String(item.id))}"]`)?.focus();
}

/** Pranešimas po bilietu pagal tai, ką mokinys gali daryti. */
const NOTE_KEYS = {
  other: 'signup.noteOther',
  needsEmail: 'signup.needsEmail',
  needsConsent: 'signup.needsConsent',
  needsClass: 'signup.needsClass',
  registered: 'signup.noteRegistered',
  full: 'signup.full',
  open: 'signup.noteOpen',
};

/** Paspaudus „Registruotis“ ant bilieto: užsirašome arba atsisakome (tikrina serveris). */
async function onRegister(item, button) {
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
  const ticket = createTicket(openItem, language, {
    registered,
    onRegister,
    onShare: (item, status) => shareWithStatus(item, lang(), status),
  });
  ticket.classList.add('sm-ticket');
  // Užsirašiusiam mygtukas leidžia atsisakyti.
  if (registered) {
    const button = ticket.querySelector('.v-register');
    button.textContent = t('signup.cancel', language);
    button.setAttribute('aria-label', `${button.textContent}: ${openItem.title[language]}`);
  }
  panel.querySelector('[data-panel-ticket]').replaceChildren(ticket);
  const key = panelNote || NOTE_KEYS[signupState(openItem, user, registeredIds)];
  panel.querySelector('[data-panel-note]').textContent = key ? t(key, language) : '';
}

// ---------- Sričių filtras ----------

/** Filtrai – tokie pat bilietėliai kaip žemėlapyje: šaknelė su srities ikona ir pavadinimas. */
function renderFilters(language) {
  const box = document.querySelector('[data-map-filters]');
  box.replaceChildren(
    ...Object.entries(categories).map(([key, names]) => {
      const chip = el('button', `sm-chip sm-cat-${key}`);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(selectedCategories.includes(key)));
      const stub = el('span', 'sm-chip-stub');
      stub.append(icon(`area-${key}`, 'sm-chip-icon'));
      chip.append(stub, el('span', '', names[language]));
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
        // Keičiame tik šį mygtuką: taip lieka klaviatūros fokusas ir telefone nepersislenka eilutė.
        chip.setAttribute('aria-pressed', String(selectedCategories.includes(key)));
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
    showStartView(map);
    status.hidden = true;
    // Grupes MapLibre perskaičiuoja priartinant – tada suderiname ir HTML žymeklius.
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
  activities = list ?? [];
  render(lang());
});

// Prisijungusiam mokiniui pažymime veiklas, į kurias jis jau užsirašęs.
getCurrentUser().then(async (current) => {
  user = current;
  if (user?.role !== 'student') return;
  registeredIds = upcomingRegisteredIds(await fetchMyActivities());
  renderPanel(lang());
});
