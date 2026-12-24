// Organizacijos puslapis „Patvirtinti valandas“ (organizacija/valandos.html).
// Rodo įvykusias organizacijos veiklas ir jų dalyvius. Po veiklos organizacija kiekvienam mokiniui
// paspaudžia „Patvirtinti“ arba „Atmesti“ (arba „Patvirtinti visus“). Duomenys – iš serverio (orgHours.js).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/tickets.css';
import '../styles/organization.css';
import { districts } from '../data/catalog.js';
import { t } from './i18n.js';
import { el, getCurrentUser, icon, setupPage } from './layout.js';
import { formatDate } from './filter.js';
import { countUp, prefersReducedMotion } from './motion.js';
import { activityProgress, fetchHours, hoursSummary, sortHoursActivities } from './orgHours.js';
import { dateBlock, numberText, setupPeople } from './orgPeople.js';

const lang = () => document.documentElement.lang;

// Būsena: veiklos iš serverio ir kaip sekėsi jas gauti
// ('loading', 'ready', 'error' arba 'migration' – serveryje dar nepaleista migracija 007).
let activities = [];
let listState = 'loading';
// Kurios veiklos kortelės atidarytos (veiklos id → true/false). Pradžioje atidarytos tos, kur kas nors laukia.
const openCards = new Map();
let account = { approved: false, rejectionReason: null, isAdmin: false };

/** Valandas tvirtinti gali tik komandos patvirtinta organizacija (serveris tikrina taip pat). */
const canConfirm = () => account.approved;

async function load() {
  const result = await fetchHours();
  if (result === null) {
    listState = 'error';
    return;
  }
  activities = result.activities;
  people.setNeedsRules(result.needsRules);
  listState = result.needsMigration ? 'migration' : 'ready';
  for (const activity of activities) {
    if (!openCards.has(activity.id))
      openCards.set(activity.id, activityProgress(activity).waiting > 0);
  }
}

// ---------- Viršus ----------

function renderSummary(language) {
  const summary = hoursSummary(activities);
  document.querySelector('[data-hours-waiting]').textContent = String(summary.waiting);
  document.querySelector('[data-hours-activities]').textContent = String(summary.activities);
  document.querySelector('[data-hours-confirmed]').textContent = numberText(
    summary.hours,
    language,
  );
}

/** Skaičiai viršuje „suskaičiuoja“ nuo nulio, kai duomenys atkeliauja pirmą kartą. */
function animateSummary() {
  if (prefersReducedMotion()) return;
  document
    .querySelectorAll('[data-hours-waiting], .p-stats dd')
    .forEach((node, i) => countUp(node, { delay: 100 + i * 80 }));
}

function renderNotes(language) {
  const locked = document.querySelector('[data-hours-locked]');
  locked.hidden = canConfirm() || account.isAdmin;
  locked.textContent = account.rejectionReason
    ? `${t('org.rejectedNote', language)} ${account.rejectionReason}`
    : t('org.notVerifiedNote', language);

  const notes = { error: 'hours.loadFailed', migration: 'hours.needsMigration' };
  const note = document.querySelector('[data-hours-note]');
  note.hidden = !notes[listState];
  note.textContent = notes[listState] ? t(notes[listState], language) : '';
}

// ---------- Sąrašas ----------

/** Kai dar nėra nė vienos įvykusios veiklos: piešinukas, paaiškinimas ir nuoroda sukurti veiklą. */
function emptyState(language) {
  const item = el('li', 'vh-empty');
  const art = el('div', 'vh-empty-art');
  art.setAttribute('aria-hidden', 'true');
  art.append(icon('time', 'h-icon vh-empty-clock'), icon('check', 'h-icon vh-empty-check'));
  const link = el('a', 'h-btn h-btn-yellow', t('org.newActivity', language));
  link.href = '/organizacija/nauja-veikla';
  item.append(
    art,
    el('h2', 'vh-empty-title', t('hours.emptyTitle', language)),
    el('p', '', t('hours.emptyText', language)),
    link,
  );
  return item;
}

/** Žyma dešinėje: „Laukia 3“, „Viskas patvirtinta“ arba „Dalyvių nėra“. */
function progressBadge(progress, language) {
  if (progress.total === 0) return el('span', 'p-badge', t('hours.noOne', language));
  if (progress.waiting === 0)
    return el('span', 'p-badge p-badge-confirmed', t('hours.allDone', language));
  return el(
    'span',
    'p-badge p-badge-pending',
    t('hours.waitingN', language).replace('{n}', String(progress.waiting)),
  );
}

/** Atidaromos kortelės vidus (orgPeople.js): priminimas, „Patvirtinti visus“ ir dalyvių sąrašas. */
function cardBody(activity, progress, language) {
  const inner = el('div', 'vh-body-inner');
  if (progress.total === 0) {
    inner.append(el('p', 'vh-none', t('hours.nobodyCame', language)));
    return inner;
  }
  inner.append(...people.renderPeople(activity, language));
  return inner;
}

function activityCard(activity, index, language) {
  const progress = activityProgress(activity);
  const open = openCards.get(activity.id) === true;
  const card = el('li', 'vh-card');
  card.classList.toggle('is-open', open);
  card.classList.toggle('is-done', progress.total > 0 && progress.waiting === 0);
  card.style.setProperty('--i', String(index));

  const bodyId = `veikla-${activity.id}`;
  const head = el('div', 'vh-head');
  const info = el('div', 'vh-info');
  const title = el('h2', 'vh-title');
  // Visa viršutinė kortelės dalis paspaudžiama (mygtuko ::after uždengia ją, žr. CSS).
  const toggle = el('button', 'vh-toggle', activity.title);
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-controls', bodyId);
  // Atidarome ir uždarome be perpiešimo, kad aukščio animacija (CSS) spėtų suveikti.
  toggle.addEventListener('click', () => {
    const nowOpen = openCards.get(activity.id) !== true;
    openCards.set(activity.id, nowOpen);
    card.classList.toggle('is-open', nowOpen);
    toggle.setAttribute('aria-expanded', String(nowOpen));
    body.inert = !nowOpen;
  });
  title.append(toggle);
  const when = el('time', '', `${formatDate(activity.date, language)}, ${activity.time}`);
  when.dateTime = activity.date;
  const meta = el('p', 'vh-meta');
  meta.append(
    when,
    ` · ${activity.address}, ${districts[activity.district]?.[language] ?? activity.district}`,
  );
  info.append(title, meta);

  // Juosta: kiek dalyvių jau peržiūrėta (patvirtinta arba atmesta).
  const done = progress.confirmed + progress.rejected;
  const meter = el('div', 'vh-meter');
  const bar = el('div', 'p-bar');
  const fill = el('span');
  fill.style.width = progress.total ? `${Math.round((done / progress.total) * 100)}%` : '0%';
  bar.append(fill);
  meter.append(
    el(
      'span',
      'p-small',
      t('hours.reviewed', language)
        .replace('{n}', String(done))
        .replace('{m}', String(progress.total)),
    ),
    bar,
  );

  const chevron = icon('chevron', 'h-icon vh-chevron');
  head.append(
    dateBlock(activity, language),
    info,
    meter,
    progressBadge(progress, language),
    chevron,
  );

  const body = el('div', 'vh-body');
  body.id = bodyId;
  body.append(cardBody(activity, progress, language));
  // Uždarytos kortelės turinio nepasiekia nei klaviatūra, nei ekrano skaitytuvas.
  body.inert = !open;
  card.append(head, body);
  return card;
}

// Kortelės „įskrenda“ tik pirmą kartą, o ne po kiekvieno paspaudimo „Patvirtinti“.
let entered = false;
function playEntrance(list) {
  if (entered) return;
  entered = true;
  list.classList.add('is-entering');
  setTimeout(() => list.classList.remove('is-entering'), 1500);
}

function renderList(language) {
  const list = document.querySelector('[data-hours-list]');
  if (listState === 'loading') {
    list.replaceChildren(el('li', 'vh-loading', t('hours.loading', language)));
    return;
  }
  if (listState !== 'ready') {
    list.replaceChildren();
    return;
  }
  const items = sortHoursActivities(activities);
  playEntrance(list);
  list.replaceChildren(
    ...(items.length === 0
      ? [emptyState(language)]
      : items.map((activity, i) => activityCard(activity, i, language))),
  );
}

function render(language) {
  document.title = t('hours.pageTitle', language);
  renderSummary(language);
  renderNotes(language);
  renderList(language);
  people.renderRules(language);
}

// ---------- Pradžia ----------

// Dalyvių eilutės, patvirtinimas ir taisyklių langas – bendri su vienos veiklos puslapiu.
const people = setupPeople({
  canDecide: canConfirm,
  getActivities: () => activities,
  setActivities: (next) => {
    activities = next;
    render(lang());
  },
  list: document.querySelector('[data-hours-list]'),
  status: document.querySelector('[data-hours-status]'),
  error: document.querySelector('[data-hours-error]'),
});

setupPage({ page: 'valandos', render });
getCurrentUser().then(async (user) => {
  account = {
    approved: user?.organizationApproved === true,
    rejectionReason: user?.organizationRejectionReason ?? null,
    isAdmin: user?.role === 'admin',
  };
  render(lang());
  await load();
  render(lang());
  animateSummary();
});
