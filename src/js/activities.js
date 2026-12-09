// Veiklų puslapis: paieška, filtrai (sritis, kada, trukmė, tik patikrintos), rikiavimas,
// bilietų ir sąrašo vaizdai, išsaugotos veiklos, „Rodyti daugiau“ ir pranešimų forma.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/tickets.css';
import '../styles/activities.css';
import { opportunities } from '../data/opportunities.js';
import { categories, districts } from '../data/catalog.js';
import { countText, t } from './i18n.js';
import {
  el,
  getCurrentUser,
  icon,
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
  readSearchParams,
  searchUrl,
  sortActivities,
} from './filter.js';
import { createTicket } from './ticket.js';
import { validateEmailOnly } from './validate.js';

const PAGE_SIZE = 6;
const WHEN = ['today', 'weekend', 'week', 'month'];
const DURATIONS = ['short', 'medium', 'day'];
const SAVED_KEY = 'voluntis-saved';
const VIEW_KEY = 'voluntis-view';

// Puslapio būsena vienoje vietoje.
const state = {
  query: '',
  district: '',
  categories: [],
  when: '',
  duration: '',
  verifiedOnly: false,
  sort: 'soonest',
  view: localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'tickets',
  shown: PAGE_SIZE,
};

const lang = () => document.documentElement.lang;

// ---------- Išsaugotos veiklos (tik šioje naršyklėje) ----------

function readSaved() {
  try {
    const ids = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter(Number.isInteger) : []);
  } catch {
    return new Set();
  }
}

const saved = readSaved();

function toggleSaved(item) {
  if (saved.has(item.id)) saved.delete(item.id);
  else saved.add(item.id);
  localStorage.setItem(SAVED_KEY, JSON.stringify([...saved]));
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

function renderAreas(language) {
  const box = document.querySelector('[data-areas]');
  box.replaceChildren(
    ...Object.entries(categories).map(([key, names]) => {
      const label = el('label', `a-area v-cat-${key}`);
      const input = el('input');
      input.type = 'checkbox';
      input.value = key;
      input.dataset.focusKey = `area-${key}`;
      input.checked = state.categories.includes(key);
      input.addEventListener('change', () => {
        const next = input.checked
          ? [...state.categories, key]
          : state.categories.filter((c) => c !== key);
        update({ categories: next });
      });
      const dot = el('span', 'a-dot');
      dot.setAttribute('aria-hidden', 'true');
      label.append(input, dot, el('span', '', names[language]));
      return label;
    }),
  );
}

/** Vieno pasirinkimo mygtukai: antras paspaudimas pasirinkimą nuima. */
function renderChoiceChips(container, values, key, labelPrefix, language) {
  container.replaceChildren(
    ...values.map((value) => {
      const chip = el('button', 'p-chip', t(`${labelPrefix}.${value}`, language));
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(state[key] === value));
      chip.dataset.focusKey = `${key}-${value}`;
      chip.addEventListener('click', () => update({ [key]: state[key] === value ? '' : value }));
      return chip;
    }),
  );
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

  if (chips.length === 0) box.replaceChildren(el('span', 'a-none', t('acts.noFilters', language)));
  else box.replaceChildren(...chips);

  // Skaičius ant mygtuko „Filtrai“ telefone
  const count = countActiveFilters(state);
  const badge = document.querySelector('[data-filter-count]');
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function clearFilters() {
  update({ query: '', district: '', categories: [], when: '', duration: '', verifiedOnly: false });
}

// ---------- Rezultatai ----------

// Neprisijungęs lankytojas, paspaudęs „Registruotis“, keliauja į registraciją su jau pasirinkta
// mokinio role. Prisijungusiam (pvz. mokiniui) kol kas parodome veiklos informaciją.
const STUDENT_SIGNUP = '/registracija?role=student';

async function registerForActivity(item) {
  const user = await getCurrentUser();
  if (user) openDetails(item);
  else globalThis.location.assign(STUDENT_SIGNUP);
}

function openDetails(item) {
  const language = lang();
  const dialog = document.getElementById('veikla');
  document.querySelector('[data-detail-title]').textContent = item.title[language];
  document.querySelector('[data-detail-description]').textContent = item.description[language];
  const rows = [
    ['acts.detailWhen', `${formatDate(item.date, language)}, ${item.time}`],
    ['acts.detailPlace', `${item.address}, ${districts[item.district][language]}`],
    [
      'acts.detailOrg',
      `${item.organization} (${t(item.verified ? 'acts.verified' : 'acts.notVerified', language)})`,
    ],
    ['acts.detailHours', `${item.hours} ${t('acts.hoursUnit', language)}`],
    ['acts.detailSpots', countText(item.spots, 'acts.spots', language)],
  ];
  document.querySelector('[data-details]').replaceChildren(
    ...rows.map(([key, value]) => {
      const row = el('div');
      row.append(el('dt', '', t(key, language)), el('dd', '', value));
      return row;
    }),
  );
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
  openDialog(dialog);
}

function renderList(language) {
  const items = sortActivities(
    filterActivities(opportunities, state, language, todayIso()),
    state.sort,
  );
  const list = document.querySelector('[data-list]');
  list.classList.toggle('is-list', state.view === 'list');
  document.querySelector('[data-found]').textContent =
    `${t('acts.found', language)}: ${countText(items.length, 'home.count', language)}`;

  const more = document.querySelector('[data-more]');
  more.hidden = items.length <= state.shown;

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
        onSave: (activity, button) => {
          toggleSaved(activity);
          const on = saved.has(activity.id);
          button.setAttribute('aria-pressed', String(on));
          button.title = t(on ? 'acts.saved' : 'acts.save', language);
        },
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
  renderActive(language);
  renderViewButtons();
  document.querySelector('[data-sort]').value = state.sort;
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
  document.querySelector('[data-clear]').addEventListener('click', clearFilters);
  document.querySelector('[data-sort]').addEventListener('change', (event) => {
    update({ sort: event.target.value });
  });
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.view;
      localStorage.setItem(VIEW_KEY, state.view);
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
setupEvents();
setupNotify();
setupPage({ page: 'veiklos', render: renderAll });
setupPageMotion();
