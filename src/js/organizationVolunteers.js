// Organizacijos puslapis „Savanoriai“ (organizacija/savanoriai.html) – paprasta savanorių CRM.
// Rodo mokinius, dalyvavusius šios organizacijos veiklose per paskutinius 12 mėn.: kiek kartų atėjo,
// kiek valandų gavo ir kada buvo paskutinį kartą. Kontaktų nerodome (BDAR: renkame minimaliai).
// Duomenys ir skaičiavimai – orgVolunteers.js.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/organization.css';
import { t } from './i18n.js';
import { el, flashStatus, setupPage, todayIso } from './layout.js';
import { formatDate } from './filter.js';
import { downloadXlsx } from './progress.js';
import { countUp, prefersReducedMotion } from './motion.js';
import {
  fetchVolunteers,
  filterVolunteers,
  sortVolunteers,
  volunteerSummary,
  volunteersToXlsx,
} from './orgVolunteers.js';

const lang = () => document.documentElement.lang;

// Būsena: savanoriai iš serverio ir kaip sekėsi juos gauti ('loading', 'ready', 'error', 'migration').
let volunteers = [];
let keepMonths = 12;
let listState = 'loading';
const tools = document.querySelector('[data-vol-tools]');

/** Ką šiuo metu pasirinkęs vartotojas: paieška, filtras, rikiavimas. */
function currentChoice() {
  return {
    query: tools.elements.query.value,
    filter: tools.elements.filter.value,
    sort: tools.elements.sort.value,
  };
}

function visibleVolunteers() {
  const choice = currentChoice();
  return sortVolunteers(filterVolunteers(volunteers, choice), choice.sort);
}

/** Skaičius su kableliu lietuviškai: 2,5. */
function numberText(value, language) {
  return value.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
}

// ---------- Viršus ----------

function renderSummary(language) {
  const summary = volunteerSummary(volunteers);
  document.querySelector('[data-vol-total]').textContent = String(summary.total);
  document.querySelector('[data-vol-returning]').textContent = String(summary.returning);
  document.querySelector('[data-vol-hours]').textContent = numberText(summary.hours, language);
}

function renderNotes(language) {
  const notes = { error: 'vol.loadFailed', migration: 'hours.needsMigration' };
  const note = document.querySelector('[data-vol-note]');
  note.hidden = !notes[listState];
  note.textContent = notes[listState] ? t(notes[listState], language) : '';
  document.querySelector('[data-vol-privacy]').textContent = t('vol.privacy', language).replace(
    '{n}',
    String(keepMonths),
  );
  tools.hidden = listState !== 'ready' || volunteers.length === 0;
}

// ---------- Sąrašas ----------

/** Pirmos vardo ir pavardės raidės apskritime, pvz. „UP“. */
function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toLocaleUpperCase();
}

/** Žyma prie vienos veiklos istorijoje: „Dalyvavo“, „Neatėjo“, „Laukia patvirtinimo“, „Užsiregistravo“. */
const STATE_BADGES = {
  attended: 'p-badge p-badge-confirmed',
  missed: 'p-badge p-badge-rejected',
  waiting: 'p-badge p-badge-pending',
  upcoming: 'p-badge',
};

function historyItem(item, language) {
  const row = el('li', 'vs-history-item');
  const when = el('time', 'vs-history-date', formatDate(item.date, language));
  when.dateTime = item.date;
  const hours =
    item.state === 'attended' && item.hours !== null
      ? `${numberText(item.hours, language)} ${t('orgs.hoursUnit', language)}`
      : '';
  row.append(
    when,
    el('span', 'vs-history-title', item.title),
    el('span', STATE_BADGES[item.state], t(`vol.state.${item.state}`, language)),
    el('span', 'vs-history-hours', hours),
  );
  return row;
}

/** Trumpa eilutė po vardu: „7 klasė · Dalyvavo 3 k. · 7,5 val.“ */
function volunteerMeta(volunteer, language) {
  const parts = [];
  if (volunteer.grade !== null) {
    parts.push(t('vol.grade', language).replace('{n}', String(volunteer.grade)));
  }
  parts.push(t('vol.attendedN', language).replace('{n}', String(volunteer.attended)));
  parts.push(`${numberText(volunteer.hours, language)} ${t('orgs.hoursUnit', language)}`);
  return parts.join(' · ');
}

function volunteerCard(volunteer, index, language) {
  const card = el('li', 'vs-card');
  card.style.setProperty('--i', String(Math.min(index, 12)));
  // <details> pats atsidaro ir užsidaro, veikia su klaviatūra ir ekrano skaitytuvu.
  const details = el('details');
  const summary = el('summary', 'vs-summary');

  const avatar = el('span', 'vh-avatar vs-avatar', initials(volunteer.name));
  avatar.setAttribute('aria-hidden', 'true');
  const who = el('div', 'vs-who');
  who.append(
    el('strong', 'vs-name', volunteer.name),
    el('span', 'vs-meta', volunteerMeta(volunteer, language)),
  );

  const last = el('div', 'vs-last');
  if (volunteer.last) {
    const when = el('time', '', formatDate(volunteer.last.date, language));
    when.dateTime = volunteer.last.date;
    last.append(el('span', 'p-small', t('vol.lastActivity', language)), when);
  }

  const badges = el('div', 'vs-badges');
  if (volunteer.waiting > 0) {
    badges.append(el('span', 'p-badge p-badge-pending', t('vol.state.waiting', language)));
  } else if (volunteer.upcoming > 0) {
    badges.append(el('span', 'p-badge', t('vol.state.upcoming', language)));
  }
  if (volunteer.missed > 0) {
    badges.append(
      el(
        'span',
        'p-badge p-badge-rejected',
        t('vol.missedN', language).replace('{n}', String(volunteer.missed)),
      ),
    );
  }

  summary.append(avatar, who, last, badges);
  const history = el('ul', 'vs-history');
  history.setAttribute('aria-label', t('vol.historyLabel', language));
  history.append(...volunteer.history.map((item) => historyItem(item, language)));
  details.append(summary, history);
  card.append(details);
  return card;
}

/** Kai savanorių dar nėra: paaiškinimas ir nuoroda sukurti veiklą. */
function emptyState(language) {
  const item = el('li', 'vh-empty');
  const link = el('a', 'h-btn h-btn-yellow', t('org.newActivity', language));
  link.href = '/organizacija/nauja-veikla';
  item.append(
    el('h2', 'vh-empty-title', t('vol.emptyTitle', language)),
    el('p', '', t('vol.emptyText', language)),
    link,
  );
  return item;
}

// Kortelės „įskrenda“ tik pirmą kartą, o ne po kiekvienos paieškos raidės.
let entered = false;
function playEntrance(list) {
  if (entered || prefersReducedMotion()) return;
  entered = true;
  list.classList.add('is-entering');
  setTimeout(() => list.classList.remove('is-entering'), 1500);
}

function renderList(language) {
  const list = document.querySelector('[data-vol-list]');
  const status = document.querySelector('[data-vol-status]');
  if (listState === 'loading') {
    list.replaceChildren(el('li', 'vh-loading', t('vol.loading', language)));
    return;
  }
  if (listState !== 'ready') {
    list.replaceChildren();
    return;
  }
  if (volunteers.length === 0) {
    list.replaceChildren(emptyState(language));
    status.textContent = '';
    return;
  }
  const items = visibleVolunteers();
  playEntrance(list);
  list.replaceChildren(
    ...(items.length === 0
      ? [el('li', 'vh-loading', t('vol.noMatch', language))]
      : items.map((volunteer, i) => volunteerCard(volunteer, i, language))),
  );
  status.textContent = t('vol.shown', language)
    .replace('{n}', String(items.length))
    .replace('{m}', String(volunteers.length));
}

function render(language) {
  document.title = t('vol.pageTitle', language);
  renderSummary(language);
  renderNotes(language);
  renderList(language);
}

// ---------- Veiksmai ----------

/** Excel failas su tuo, kas dabar matoma sąraše (po paieškos ir filtro). Be el. pašto ir kitų kontaktų. */
function exportExcel() {
  const language = lang();
  const headers = [
    t('vol.file.name', language),
    t('vol.file.grade', language),
    t('vol.file.attended', language),
    t('vol.file.missed', language),
    t('vol.file.hours', language),
    t('vol.file.lastDate', language),
    t('vol.file.lastTitle', language),
  ];
  const labels = {
    title: t('vol.file.title', language),
    dateLabel: t('vol.file.downloadedOn', language),
    date: todayIso(),
    headers,
  };
  downloadXlsx('voluntis-savanoriai.xlsx', volunteersToXlsx(visibleVolunteers(), labels));
  flashStatus(document.querySelector('[data-vol-status]'), t('vol.downloaded', language));
}

tools.addEventListener('submit', (event) => event.preventDefault());
tools.addEventListener('input', () => renderList(lang()));
tools.addEventListener('change', () => renderList(lang()));
document.querySelector('[data-vol-export]').addEventListener('click', exportExcel);

// ---------- Pradžia ----------

setupPage({ page: 'savanoriai', render });
fetchVolunteers().then((result) => {
  if (result === null) {
    listState = 'error';
  } else {
    volunteers = result.volunteers;
    keepMonths = result.keepMonths;
    listState = result.needsMigration ? 'migration' : 'ready';
  }
  render(lang());
  if (!prefersReducedMotion()) {
    document
      .querySelectorAll('[data-vol-total], .p-stats dd')
      .forEach((node, i) => countUp(node, { delay: 100 + i * 80 }));
  }
});
