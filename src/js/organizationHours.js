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
import {
  el,
  flashStatus,
  getCurrentUser,
  icon,
  openDialog,
  setupDialog,
  setupPage,
} from './layout.js';
import { formatDate } from './filter.js';
import { shortMonth } from './ticket.js';
import { countUp, prefersReducedMotion } from './motion.js';
import {
  acceptRules,
  activityProgress,
  applyDecision,
  decisionTime,
  fetchHours,
  hoursSummary,
  sendHoursAction,
  sortHoursActivities,
} from './orgHours.js';

const lang = () => document.documentElement.lang;

// Būsena: veiklos iš serverio ir kaip sekėsi jas gauti
// ('loading', 'ready', 'error' arba 'migration' – serveryje dar nepaleista migracija 007).
let activities = [];
let listState = 'loading';
// Kurios veiklos kortelės atidarytos (veiklos id → true/false). Pradžioje atidarytos tos, kur kas nors laukia.
const openCards = new Map();
// Kuris dalyvis ką tik pakeistas – jo eilutei parodome trumpą animaciją.
let justChanged = null;
// Ar prieš patvirtinant dar reikia sutikti su taisyklėmis ir ką daryti sutikus (paspaustas patvirtinimas).
let needsRules = false;
let afterRules = null;
let account = { approved: false, rejectionReason: null, isAdmin: false };

/** Valandas tvirtinti gali tik komandos patvirtinta organizacija (serveris tikrina taip pat). */
const canConfirm = () => account.approved;

/** Skaičius su kableliu lietuviškai: 2,5. */
function numberText(value, language) {
  return value.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
}

async function load() {
  const result = await fetchHours();
  if (result === null) {
    listState = 'error';
    return;
  }
  activities = result.activities;
  needsRules = result.needsRules;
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

/** Spalvota data kortelės kairėje (kaip veiklų bilietuose). */
function dateBlock(activity, language) {
  const block = el('div', `vh-date v-cat-${activity.category}`);
  block.setAttribute('aria-hidden', 'true');
  block.append(
    el('span', 'vh-day', String(Number(activity.date.slice(8, 10)))),
    el('span', 'vh-month', shortMonth(activity.date, language)),
  );
  return block;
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

/** Pirmos vardo ir pavardės raidės apskritime, pvz. „UP“. */
function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toLocaleUpperCase();
}

/** Mažas mygtukas su dalyvio vardu ekrano skaitytuvui („Patvirtinti: Ugnė P.“). */
function personButton(className, key, person, onClick, language) {
  const button = el('button', className, t(key, language));
  button.type = 'button';
  button.setAttribute('aria-label', `${t(key, language)}: ${person.name}`);
  button.addEventListener('click', () => onClick(button));
  return button;
}

/** Eilutė po vardu: „Patvirtino Vida Valandaitė, 2026 m. gruodžio 23 d., 14:41“. */
function decisionNote(person, language) {
  const { date, time } = decisionTime(person.decision.at);
  const key = person.status === 'confirmed' ? 'hours.confirmedBy' : 'hours.rejectedBy';
  return `${t(key, language)} ${person.decision.by}, ${formatDate(date, language)}, ${time}`;
}

function personRow(person, activity, language) {
  const row = el('li', `o-person vh-person is-${person.status}`);
  if (justChanged === person.id) row.classList.add('is-changed');

  const avatar = el('span', 'vh-avatar', initials(person.name));
  avatar.setAttribute('aria-hidden', 'true');
  const who = el('div', 'o-person-who');
  who.append(el('strong', '', person.name));
  if (person.status !== 'registered' && person.decision) {
    who.append(el('span', '', decisionNote(person, language)));
  }

  const hours = el(
    'span',
    'o-person-hours',
    `${numberText(activity.hours, language)} ${t('orgs.hoursUnit', language).toLocaleUpperCase()}`,
  );

  const actions = el('div', 'o-person-actions');
  const decide = (status) => (button) => changePerson(person, status, button);
  if (person.status === 'registered') {
    if (canConfirm()) {
      actions.append(
        personButton(
          'h-btn h-btn-green h-btn-small',
          'orgs.confirm',
          person,
          decide('confirmed'),
          language,
        ),
        personButton(
          'h-btn h-btn-line h-btn-small',
          'orgs.reject',
          person,
          decide('rejected'),
          language,
        ),
      );
    } else {
      actions.append(el('span', 'p-badge p-badge-pending', t('hours.waiting', language)));
    }
  } else {
    const badge = el('span', `p-badge p-badge-${person.status} vh-stamp`);
    badge.append(
      icon(person.status === 'confirmed' ? 'check' : 'cross', 'h-icon'),
      t(person.status === 'confirmed' ? 'orgs.confirmed' : 'orgs.rejected', language),
    );
    actions.append(badge);
    if (canConfirm()) {
      actions.append(personButton('o-undo', 'orgs.undo', person, decide('registered'), language));
    }
  }
  row.append(avatar, who, hours, actions);
  return row;
}

/** Priminimas virš dalyvių: ką organizacija patvirtina, ir nuoroda į taisykles. */
function rulesReminder(language) {
  const box = el('div', 'vh-remind');
  const link = el('button', 'vh-remind-link', t('rules.link', language));
  link.type = 'button';
  link.addEventListener('click', () => showRules());
  const text = el('p', '', `${t('rules.reminder', language)} `);
  text.append(link);
  box.append(icon('info'), text);
  return box;
}

/** Atidaromos kortelės vidus: priminimas, „Patvirtinti visus“ ir dalyvių sąrašas. */
function cardBody(activity, progress, language) {
  const inner = el('div', 'vh-body-inner');
  if (progress.total === 0) {
    inner.append(el('p', 'vh-none', t('hours.nobodyCame', language)));
    return inner;
  }
  if (canConfirm() && progress.waiting > 0) {
    inner.append(rulesReminder(language));
    const bar = el('div', 'vh-toolbar');
    const all = el('button', 'h-btn h-btn-dark h-btn-small', t('orgs.confirmAll', language));
    all.type = 'button';
    all.setAttribute('aria-label', `${t('orgs.confirmAll', language)}: ${activity.title}`);
    all.addEventListener('click', () => confirmAll(activity, all));
    bar.append(el('p', 'p-small', t('hours.confirmAllHint', language)), all);
    inner.append(bar);
  }
  const people = el('ul', 'o-people');
  people.append(...activity.participants.map((person) => personRow(person, activity, language)));
  inner.append(people);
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
  renderRules(language);
}

// ---------- Taisyklės ----------

const rulesDialog = document.querySelector('#taisykles');
const rulesForm = rulesDialog.querySelector('[data-rules]');
const rulesError = rulesDialog.querySelector('[data-rules-error]');

function renderRules(language) {
  const rules = ['rules.1', 'rules.2', 'rules.3', 'rules.4'].map((key) => {
    const item = el('li');
    item.append(icon('check'), el('span', '', t(key, language)));
    return item;
  });
  rulesDialog.querySelector('[data-rules-list]').replaceChildren(...rules);
  rulesDialog.querySelector('[data-rules-submit]').textContent = t(
    afterRules ? 'rules.acceptAndConfirm' : 'rules.accept',
    language,
  );
}

/** Atidaro taisykles. next – patvirtinimas, kurį atliksime, kai organizacija sutiks. */
function showRules(next = null) {
  afterRules = next;
  rulesForm.reset();
  rulesError.textContent = '';
  // Jau sutikus taisykles galima tik perskaityti.
  rulesDialog.querySelector('[data-rules-accept]').hidden = !needsRules;
  rulesDialog.querySelector('[data-rules-lead]').hidden = !needsRules;
  renderRules(lang());
  if (!rulesDialog.open) openDialog(rulesDialog);
}

rulesForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = rulesDialog.querySelector('[data-rules-submit]');
  if (submit.disabled || !needsRules) return;
  if (!rulesForm.elements.accept.checked) {
    rulesError.textContent = t('rules.errorAgree', lang());
    rulesForm.elements.accept.focus();
    return;
  }
  rulesError.textContent = '';
  submit.disabled = true;
  const accepted = await acceptRules();
  submit.disabled = false;
  if (!accepted) {
    rulesError.textContent = t('org.actionFailed', lang());
    return;
  }
  needsRules = false;
  // Jei laukiant atsakymo langas uždarytas („Dar ne“), valandų nebetvirtiname.
  const next = rulesDialog.open ? afterRules : null;
  rulesDialog.close();
  next?.();
});

// ---------- Veiksmai ----------

function showError() {
  flashStatus(document.querySelector('[data-hours-error]'), t('org.actionFailed', lang()), 8000);
}

/** Patvirtina, atmeta arba grąžina į „laukia“ vieną dalyvį. */
async function changePerson(person, status, button) {
  if (button.disabled) return;
  if (status === 'confirmed' && needsRules) {
    showRules(() => changePerson(person, status, button));
    return;
  }
  button.disabled = true;
  const action = { confirmed: 'confirm', rejected: 'reject', registered: 'undo' }[status];
  try {
    const { status: code, data } = await sendHoursAction(action, { id: person.id });
    if (code !== 200) throw new Error(String(code));
    activities = applyDecision(activities, person.id, status, data.decision);
    justChanged = person.id;
    render(lang());
    // Fokusas lieka toje pačioje eilutėje (ant „Atšaukti“ arba „Patvirtinti“).
    document.querySelector(`.vh-person.is-changed button`)?.focus({ preventScroll: true });
    announce(status, person.name);
  } catch {
    button.disabled = false;
    showError();
  }
}

async function confirmAll(activity, button) {
  if (button.disabled) return;
  if (needsRules) {
    showRules(() => confirmAll(activity, button));
    return;
  }
  button.disabled = true;
  try {
    const { status, data } = await sendHoursAction('confirmAll', { activityId: activity.id });
    if (status !== 200) throw new Error(String(status));
    for (const person of activity.participants) {
      if (person.status === 'registered') {
        activities = applyDecision(activities, person.id, 'confirmed', data.decision);
      }
    }
    justChanged = null;
    render(lang());
    document.querySelector('[data-hours-list]').classList.add('is-cascade');
    setTimeout(
      () => document.querySelector('[data-hours-list]').classList.remove('is-cascade'),
      900,
    );
    announce('all', activity.title);
  } catch {
    button.disabled = false;
    showError();
  }
}

/** Pranešimas ekrano skaitytuvui ir akims: „Patvirtinta: Ugnė Petrauskaitė“. */
function announce(kind, name) {
  const key = {
    confirmed: 'hours.didConfirm',
    rejected: 'hours.didReject',
    registered: 'hours.didUndo',
    all: 'hours.didConfirmAll',
  }[kind];
  flashStatus(document.querySelector('[data-hours-status]'), `${t(key, lang())}: ${name}`, 6000);
}

// ---------- Pradžia ----------

setupPage({ page: 'valandos', render });
setupDialog(rulesDialog);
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
