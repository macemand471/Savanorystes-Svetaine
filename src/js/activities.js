// Veiklų puslapis: paieška, filtrai (sritis, kada, trukmė, tik patikrintos, išsaugotos), rikiavimas,
// bilietų ir sąrašo vaizdai, išsaugotos veiklos, „Rodyti daugiau“ ir pranešimų forma.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/tickets.css';
import '../styles/activities.css';
import { categories, districts } from '../data/catalog.js';
import { countText, t } from './i18n.js';
import {
  el,
  getCurrentUser,
  icon,
  isStudentArea,
  openDialog,
  setupDialog,
  setupPage,
  showFormErrors,
  todayIso,
} from './layout.js';
import { setupPageMotion } from './motion.js';
import {
  catalogOptions,
  countActiveFilters,
  filterActivities,
  formatDate,
  readCategoryParam,
  readSearchParams,
  searchUrl,
  sortActivities,
} from './filter.js';
import { createTicket } from './ticket.js';
import { readActivityParam, shareWithStatus } from './share.js';
import { registerHref, studentActivityPath } from './auth.js';
import { fetchPublicActivities } from './publicActivities.js';
import {
  changeSignup,
  fetchMyActivities,
  signupState,
  upcomingRegisteredIds,
} from './studentSignup.js';
import { validateEmailOnly } from './validate.js';
import { SAVED_ACTIVITIES_KEY, browserStorage } from './storage.js';

const PAGE_SIZE = 6;
const WHEN = ['today', 'weekend', 'week', 'month'];
const DURATIONS = ['short', 'medium', 'day'];
const VIEW_KEY = 'voluntis-view';

// Puslapio būsena vienoje vietoje.
const state = {
  query: '',
  district: '',
  categories: [],
  when: '',
  duration: '',
  verifiedOnly: false,
  savedOnly: false,
  sort: 'soonest',
  view: browserStorage().getItem(VIEW_KEY) === 'list' ? 'list' : 'tickets',
  shown: PAGE_SIZE,
};

const lang = () => document.documentElement.lang;

// Veiklos iš duomenų bazės. loadState: 'loading' (kraunama), 'ready' arba 'error' (serveris nepasiekiamas).
let opportunities = [];
let loadState = 'loading';

// Draugo atsiųsta veikla. Perskaitome iš karto, nes syncUrl() adresą netrukus perrašo.
const sharedId = readActivityParam(location.search);
let sharedMissing = false;

// ---------- Išsaugotos veiklos (tik šioje naršyklėje) ----------

function readSaved() {
  try {
    const ids = JSON.parse(browserStorage().getItem(SAVED_ACTIVITIES_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter(Number.isInteger) : []);
  } catch {
    return new Set();
  }
}

const saved = readSaved();

function toggleSaved(item) {
  if (saved.has(item.id)) saved.delete(item.id);
  else saved.add(item.id);
  browserStorage().setItem(SAVED_ACTIVITIES_KEY, JSON.stringify([...saved]));
  renderSavedButton();
}

/** Kiek išsaugotų veiklų dar yra sąraše (pasibaigusių serveris nebegrąžina). */
function savedCount() {
  return opportunities.filter((item) => saved.has(item.id)).length;
}

/** Mygtukas „Išsaugotos“ virš rezultatų: ar įjungtas ir kiek veiklų išsaugota. */
function renderSavedButton() {
  const count = savedCount();
  document.querySelector('[data-saved-only]').setAttribute('aria-pressed', String(state.savedOnly));
  const badge = document.querySelector('[data-saved-count]');
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

// ---------- Filtrai ----------

/** Pakeičia filtrą, grąžina rodymą į pirmą puslapį ir perpiešia rezultatus. */
function update(changes) {
  Object.assign(state, changes, { shown: PAGE_SIZE });
  // Perpiešus mygtukai sukuriami iš naujo, todėl grąžiname fokusą į tą patį valdiklį.
  const focusKey = document.activeElement?.dataset?.focusKey;
  renderAll(lang());
  if (focusKey) document.querySelector(`[data-focus-key="${focusKey}"]`)?.focus();
}

/** Viena sritis: spalvota ikona apskritime, pavadinimas ir varnelė dešinėje. */
function createArea(key) {
  const label = el('label', `a-area a-area-${key}`);
  const circle = el('span', 'a-area-circle');
  circle.append(icon(`area-${key}`, 'a-area-icon'));
  const input = el('input');
  input.type = 'checkbox';
  input.value = key;
  input.dataset.focusKey = `area-${key}`;
  input.addEventListener('change', () => {
    const next = input.checked
      ? [...state.categories, key]
      : state.categories.filter((c) => c !== key);
    update({ categories: next });
  });
  label.append(circle, el('span', 'a-area-name'), input);
  return label;
}

function renderAreas(language) {
  const box = document.querySelector('[data-areas]');
  // Sritis sukuriame tik vieną kartą. Jei jas perpieštume kaskart, neveiktų animacijos.
  if (!box.children.length) {
    box.replaceChildren(...Object.keys(categories).map(createArea));
  }
  for (const input of box.querySelectorAll('input')) {
    const key = input.value;
    input.checked = state.categories.includes(key);
    input.closest('.a-area').querySelector('.a-area-name').textContent = categories[key][language];
  }
}

/** Vieno pasirinkimo mygtukai: antras paspaudimas pasirinkimą nuima.
    Mygtukus sukuriame tik vieną kartą (kaip sritis), kitaip neveiktų varnelės animacija. */
function renderChoiceChips(container, values, key, labelPrefix, language) {
  if (!container.children.length) {
    container.replaceChildren(
      ...values.map((value) => {
        const chip = el('button', 'p-chip');
        chip.type = 'button';
        chip.dataset.value = value;
        chip.dataset.focusKey = `${key}-${value}`;
        chip.addEventListener('click', () => update({ [key]: state[key] === value ? '' : value }));
        return chip;
      }),
    );
  }
  for (const chip of container.children) {
    chip.textContent = t(`${labelPrefix}.${chip.dataset.value}`, language);
    chip.setAttribute('aria-pressed', String(state[key] === chip.dataset.value));
  }
}

function renderSearchBar(language) {
  const form = document.querySelector('[data-search]');
  form.elements.query.value = state.query;

  const district = form.elements.district;
  const first = district.options[0];
  first.textContent = t('acts.allVilnius', language);
  district.replaceChildren(
    first,
    ...catalogOptions(districts, language).map(([key, name]) => new Option(name, key)),
  );
  district.value = state.district;

  const when = form.elements.when;
  when.replaceChildren(
    new Option(t('acts.when.any', language), ''),
    ...WHEN.map((value) => new Option(t(`acts.when.${value}`, language), value)),
  );
  when.value = state.when;
}

function renderSwitch() {
  document
    .querySelector('[data-verified]')
    .setAttribute('aria-checked', String(state.verifiedOnly));
}

/** Pasirinktų filtrų žymos su „×“, kad būtų galima juos nuimti po vieną. */
function renderActive(language) {
  const box = document.querySelector('[data-active]');
  const chips = [];
  const add = (text, changes) => {
    const chip = el('button', 'a-tag');
    chip.type = 'button';
    chip.setAttribute('aria-label', `${t('acts.removeFilter', language)}: ${text}`);
    chip.append(el('span', '', text), icon('cross'));
    chip.addEventListener('click', () => update(changes));
    chips.push(chip);
  };
  if (state.query) add(`„${state.query}“`, { query: '' });
  if (state.district) add(districts[state.district][language], { district: '' });
  for (const key of state.categories)
    add(categories[key][language], { categories: state.categories.filter((c) => c !== key) });
  if (state.when) add(t(`acts.when.${state.when}`, language), { when: '' });
  if (state.duration) add(t(`acts.duration.${state.duration}`, language), { duration: '' });
  if (state.verifiedOnly) add(t('acts.verifiedOnly', language), { verifiedOnly: false });

  // „Išsaugotos“ žymos neturi: jos mygtukas matomas čia pat, šalia rikiavimo.
  if (chips.length === 0 && !state.savedOnly)
    box.replaceChildren(el('span', 'a-none', t('acts.noFilters', language)));
  else box.replaceChildren(...chips);

  // Skaičius ant mygtuko „Filtrai“ telefone
  const count = countActiveFilters(state);
  const badge = document.querySelector('[data-filter-count]');
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function clearFilters() {
  update({
    query: '',
    district: '',
    categories: [],
    when: '',
    duration: '',
    verifiedOnly: false,
    savedOnly: false,
  });
}

// ---------- Rezultatai ----------

// Neprisijungęs lankytojas, paspaudęs „Registruotis“, keliauja į registraciją su jau pasirinkta
// mokinio role, o po jos grįžta prie tos pačios veiklos. Prisijungusiam atidarome veiklos langą:
// mokinys jame užsirašo arba atsisako.
function openRegistration(item) {
  globalThis.location.assign(registerHref(studentActivityPath(item.id)));
}

// Prisijungęs vartotojas ir būsimos veiklos, į kurias mokinys jau užsirašęs (jų ID).
let user = null;
let registeredIds = new Set();

async function registerForActivity(item) {
  user = await getCurrentUser();
  if (user) openDetails(item);
  else openRegistration(item);
}

/** Pranešimas lango apačioje pagal tai, ką mokinys gali daryti su veikla. */
const NOTE_KEYS = {
  other: 'signup.noteOther',
  needsEmail: 'signup.needsEmail',
  needsConsent: 'signup.needsConsent',
  needsClass: 'signup.needsClass',
  registered: 'signup.noteRegistered',
  full: 'signup.full',
  open: 'signup.noteOpen',
};

/** Užsirašymo mygtukas ir pranešimas veiklos lange. `message` – nebūtinas klaidos raktas. */
function paintSignup(item, language, message = '') {
  const mode = signupState(item, user, registeredIds);
  const button = document.querySelector('[data-detail-register]');
  const isStudent = mode !== 'guest' && mode !== 'other';
  // Neprisijungęs langą mato tik atėjęs su draugo nuoroda: jam mygtukas veda į registraciją.
  button.hidden = !isStudent && mode !== 'guest';
  button.disabled = ['needsEmail', 'needsConsent', 'needsClass', 'full'].includes(mode);
  button.textContent = t(mode === 'registered' ? 'signup.cancel' : 'signup.register', language);
  button.className = `h-btn ${mode === 'registered' ? 'h-btn-line' : 'h-btn-green'}`;
  const key = message || NOTE_KEYS[mode];
  document.querySelector('[data-detail-note]').textContent = key ? t(key, language) : '';
}

/** Mokinys užsirašo arba atsisako. Po atsakymo atnaujiname langą ir sąrašą. */
async function toggleSignup(item, button) {
  const action = registeredIds.has(item.id) ? 'cancel' : 'register';
  button.disabled = true;
  button.classList.add('is-loading');
  const result = await changeSignup(item.id, action);
  button.classList.remove('is-loading');
  const language = lang();
  if (result.ok) {
    if (action === 'register') registeredIds.add(item.id);
    else registeredIds.delete(item.id);
    item.spotsLeft = result.spotsLeft;
    renderDetailRows(item, language);
    paintSignup(item, language, action === 'register' ? 'signup.done' : 'signup.cancelled');
    renderList(language);
  } else {
    paintSignup(item, language, result.error);
  }
}

/** Veiklos lango eilutės: kada, kur, organizacija, valandos, laisvos vietos. */
function renderDetailRows(item, language) {
  const rows = [
    ['acts.detailWhen', `${formatDate(item.date, language)}, ${item.time}`],
    ['acts.detailPlace', `${item.address}, ${districts[item.district][language]}`],
    [
      'acts.detailOrg',
      `${item.organization} (${t(item.verified ? 'acts.verified' : 'acts.notVerified', language)})`,
    ],
    ['acts.detailHours', `${item.hours} ${t('acts.hoursUnit', language)}`],
    ['acts.detailSpots', countText(item.spotsLeft ?? item.spots, 'acts.spots', language)],
  ];
  document.querySelector('[data-details]').replaceChildren(
    ...rows.map(([key, value]) => {
      const row = el('div');
      row.append(el('dt', '', t(key, language)), el('dd', '', value));
      return row;
    }),
  );
}

function openDetails(item) {
  const language = lang();
  const dialog = document.getElementById('veikla');
  document.querySelector('[data-detail-title]').textContent = item.title[language];
  document.querySelector('[data-detail-description]').textContent = item.description[language];
  renderDetailRows(item, language);
  const save = document.querySelector('[data-detail-save]');
  const paint = () => {
    save.textContent = saved.has(item.id) ? t('acts.unsave', language) : t('acts.save', language);
  };
  paint();
  save.onclick = () => {
    toggleSaved(item);
    paint();
    renderList(language);
  };
  paintSignup(item, language);
  const register = document.querySelector('[data-detail-register]');
  register.onclick = () => {
    if (user) toggleSignup(item, register);
    else openRegistration(item);
  };
  const shareStatus = document.querySelector('[data-share-status]');
  shareStatus.textContent = '';
  document.querySelector('[data-detail-share]').onclick = () =>
    shareWithStatus(item, language, shareStatus);
  openDialog(dialog);
}

/** Atidaro veiklą iš draugo nuorodos (veiklos?veikla=5) arba parašo, kad jos nebėra. */
function openSharedActivity() {
  if (sharedId === null || loadState !== 'ready') return;
  const item = opportunities.find((activity) => activity.id === sharedId);
  if (item) openDetails(item);
  else {
    sharedMissing = true;
    renderSharedMissing(lang());
    // Pranešimas yra prie sąrašo, todėl telefone be slinkimo jo nesimatytų.
    document.querySelector('[data-shared-missing]')?.scrollIntoView({ block: 'center' });
  }
}

function renderSharedMissing(language) {
  const note = document.querySelector('[data-shared-missing]');
  if (note) note.textContent = sharedMissing ? t('acts.sharedMissing', language) : '';
}

/**
 * Kai veiklų iš viso nėra (ne dėl filtrų): ramus pranešimas vietoj tuščios vietos.
 * Organizacijoms – nuoroda, kaip įkelti veiklą.
 */
function noActivitiesBlock(language) {
  const box = el('div', 'a-empty');
  if (loadState === 'loading') {
    box.append(el('p', '', t('acts.loading', language)));
    return box;
  }
  const failed = loadState === 'error';
  box.append(
    el('p', 'a-empty-title', t(failed ? 'acts.loadFailed' : 'acts.noneYet', language)),
    el('p', 'a-empty-text', t(failed ? 'acts.loadFailedText' : 'acts.noneYetText', language)),
  );
  // Mokinio erdvėje kvietimo organizacijoms nerodome.
  if (!failed && !isStudentArea()) {
    const link = el('a', 'h-btn h-btn-line', t('acts.forOrgs', language));
    link.href = '/organizacijoms';
    box.append(link);
  }
  return box;
}

/** Įjungtas filtras „Išsaugotos“, bet dar nieko neišsaugota: paaiškiname, kaip išsaugoti. */
function noSavedBlock(language) {
  const box = el('div', 'a-empty');
  const showAll = el('button', 'h-btn h-btn-dark', t('acts.showAll', language));
  showAll.type = 'button';
  showAll.addEventListener('click', () => {
    update({ savedOnly: false });
    document.querySelector('[data-saved-only]').focus();
  });
  box.append(
    el('p', 'a-empty-title', t('acts.noSaved', language)),
    el('p', 'a-empty-text', t('acts.noSavedText', language)),
    showAll,
  );
  return box;
}

function renderList(language) {
  if (opportunities.length === 0) {
    document.querySelector('[data-list]').replaceChildren(noActivitiesBlock(language));
    document.querySelector('[data-found]').textContent = '';
    document.querySelector('[data-more]').hidden = true;
    return;
  }
  const items = sortActivities(
    filterActivities(
      opportunities,
      { ...state, savedIds: state.savedOnly ? saved : null },
      language,
      todayIso(),
    ),
    state.sort,
  );
  const list = document.querySelector('[data-list]');
  list.classList.toggle('is-list', state.view === 'list');
  document.querySelector('[data-found]').textContent =
    `${t('acts.found', language)}: ${countText(items.length, 'home.count', language)}`;

  const more = document.querySelector('[data-more]');
  more.hidden = items.length <= state.shown;

  if (state.savedOnly && savedCount() === 0) {
    list.replaceChildren(noSavedBlock(language));
    return;
  }
  if (items.length === 0) {
    const empty = el('div', 'a-empty');
    const reset = el('button', 'h-btn h-btn-dark', t('acts.clear', language));
    reset.type = 'button';
    reset.addEventListener('click', clearFilters);
    empty.append(el('p', '', t('acts.empty', language)), reset);
    list.replaceChildren(empty);
    return;
  }

  list.replaceChildren(
    ...items.slice(0, state.shown).map((item) =>
      createTicket(item, language, {
        saved: saved.has(item.id),
        registered: registeredIds.has(item.id),
        onSave: (activity, button) => {
          toggleSaved(activity);
          const on = saved.has(activity.id);
          button.setAttribute('aria-pressed', String(on));
          button.title = t(on ? 'acts.saved' : 'acts.save', language);
          // Žiūrint tik išsaugotas, nuimta veikla dingsta iš sąrašo, todėl fokusą perkeliame į filtrą.
          if (state.savedOnly) {
            renderList(language);
            document.querySelector('[data-saved-only]').focus();
          }
        },
        onShare: (activity, status) => shareWithStatus(activity, language, status),
        onRegister: registerForActivity,
      }),
    ),
  );
}

function renderViewButtons() {
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.view === state.view));
  });
}

/** Paieškos laukus įrašome į adresą, kad nuorodą būtų galima nusiųsti draugui. */
function syncUrl() {
  history.replaceState(null, '', searchUrl({ query: state.query, district: state.district }));
}

function renderAll(language) {
  document.title = t('acts.pageTitle', language);
  document.querySelector('[data-total]').textContent = countText(
    opportunities.length,
    'home.count',
    language,
  );
  renderSearchBar(language);
  renderAreas(language);
  renderChoiceChips(
    document.querySelector('[data-when-chips]'),
    WHEN,
    'when',
    'acts.when',
    language,
  );
  renderChoiceChips(
    document.querySelector('[data-duration-chips]'),
    DURATIONS,
    'duration',
    'acts.duration',
    language,
  );
  renderSwitch();
  renderSavedButton();
  renderActive(language);
  renderViewButtons();
  document.querySelector('[data-sort]').value = state.sort;
  renderSharedMissing(language);
  renderList(language);
  syncUrl();
}

// ---------- Įvykiai ----------

function setupEvents() {
  const form = document.querySelector('[data-search]');
  // Rašant paieška atnaujinama iš karto; „Ieškoti“ nuveda prie rezultatų (patogu telefone).
  form.elements.query.addEventListener('input', () => {
    Object.assign(state, { query: form.elements.query.value.trim(), shown: PAGE_SIZE });
    renderActive(lang());
    renderList(lang());
    syncUrl();
  });
  form.elements.district.addEventListener('change', () =>
    update({ district: form.elements.district.value }),
  );
  form.elements.when.addEventListener('change', () => update({ when: form.elements.when.value }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    update({ query: form.elements.query.value.trim() });
    document.getElementById('rezultatai').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  document.querySelector('[data-verified]').addEventListener('click', () => {
    update({ verifiedOnly: !state.verifiedOnly });
  });
  document.querySelector('[data-saved-only]').addEventListener('click', () => {
    update({ savedOnly: !state.savedOnly });
  });
  document.querySelector('[data-clear]').addEventListener('click', clearFilters);
  document.querySelector('[data-sort]').addEventListener('change', (event) => {
    update({ sort: event.target.value });
  });
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.view;
      browserStorage().setItem(VIEW_KEY, state.view);
      renderViewButtons();
      renderList(lang());
    });
  });
  document.querySelector('[data-more]').addEventListener('click', () => {
    const firstNew = state.shown;
    state.shown += PAGE_SIZE;
    renderList(lang());
    // Fokusą perkeliame į pirmą naujai parodytą veiklą.
    document.querySelectorAll('[data-list] .v-register')[firstNew]?.focus();
  });

  const toggle = document.querySelector('[data-filters-toggle]');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    document.querySelector('[data-filters]').classList.toggle('is-open', open);
  });

  setupDialog(document.getElementById('veikla'));
}

function setupNotify() {
  const form = document.querySelector('[data-notify]');
  const status = document.querySelector('[data-notify-status]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const errors = validateEmailOnly(Object.fromEntries(new FormData(form)));
    const first = showFormErrors(form, ['email'], errors, lang());
    status.textContent = '';
    if (first) {
      form.elements.email.focus();
      return;
    }
    // Serverio dar nėra, todėl el. pašto niekur nesaugome ir sąžiningai tai parašome.
    status.textContent = t('acts.notifyDone', lang());
    form.reset();
  });
}

// Paieška iš pagrindinio puslapio atkeliauja adrese, pvz. veiklos?query=šunys&district=antakalnis.
Object.assign(state, readSearchParams(location.search, districts));
state.categories = readCategoryParam(location.search, categories);
setupEvents();
setupNotify();
setupPage({ page: 'veiklos', render: renderAll });
setupPageMotion();
// Prisijungusiam mokiniui pažymime veiklas, į kurias jis jau užsirašęs.
const userReady = getCurrentUser().then(async (current) => {
  user = current;
  if (user?.role !== 'student') return;
  registeredIds = upcomingRegisteredIds(await fetchMyActivities());
  renderList(lang());
});
fetchPublicActivities().then(async (list) => {
  opportunities = list ?? [];
  loadState = list === null ? 'error' : 'ready';
  renderAll(lang());
  // Langas turi žinoti, ar mokinys prisijungęs ir jau užsirašęs, todėl palaukiame.
  await userReady;
  openSharedActivity();
});
