// Organizacijos skydelis (organizacija/index.html): skaičiai, valandų patvirtinimas ir veiklų sąrašas.
// Puslapį mato tik prisijungusi organizacija (žr. guardArea faile layout.js).
// Duomenys kol kas pavyzdiniai (src/data/sampleOrganization.js), kol jų nesaugome duomenų bazėje.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/organization.css';
import { sampleOrganization } from '../data/sampleOrganization.js';
import { categories, districts } from '../data/catalog.js';
import { t } from './i18n.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  openDialog,
  setupDialog,
  setupPage,
  showFormErrors,
  todayIso,
} from './layout.js';
import { catalogOptions, formatDate } from './filter.js';
import { validateActivity } from './validate.js';

// Žymos spalva pagal veiklos būseną (klasės iš pages.css).
const STATUS_BADGE = { upcoming: 'progress', draft: 'muted', past: 'done' };

// Kiekvieno dalyvio būsena: 'pending', 'confirmed' arba 'rejected'.
const decisions = new Map(sampleOrganization.pending.students.map((s) => [s.id, 'pending']));

const lang = () => document.documentElement.lang;

// Prisijungusios organizacijos duomenys iš serverio (/api/vartotojas.php).
// Kol jie neatėjo, rodome pavyzdinį pavadinimą ir laikome, kad organizacija dar nepatvirtinta.
const account = { name: sampleOrganization.name, approved: false };

/** Valandas tvirtinti gali tik komandos patvirtinta organizacija (serveris tai tikrins taip pat). */
const canConfirm = () => account.approved;

// Veiklos, kurias rodo sąrašas. Kopija, kad galėtume pridėti naujų (kol kas tik naršyklėje).
const activities = sampleOrganization.activities.map((a) => ({ ...a }));

const ACTIVITY_FIELDS = [
  'title',
  'category',
  'district',
  'address',
  'date',
  'time',
  'spots',
  'hours',
  'description',
];

/** Skydelio skaičiai: aktyvios veiklos (ne juodraščiai, dar neįvykusios) ir užsiregistravę mokiniai. */
export function orgSummary(activities) {
  const active = activities.filter((a) => a.status === 'upcoming');
  return {
    active: active.length,
    students: active.reduce((total, a) => total + a.registered, 0),
  };
}

function waitingCount() {
  return [...decisions.values()].filter((state) => state === 'pending').length;
}

function confirmedHours() {
  return sampleOrganization.pending.students
    .filter((s) => decisions.get(s.id) === 'confirmed')
    .reduce((total, s) => total + s.hours, 0);
}

function renderHead(language) {
  document.querySelector('[data-org-name]').textContent = account.name;
  const status = document.querySelector('[data-org-status]');
  status.className = `p-badge p-badge-${account.approved ? 'confirmed' : 'pending'}`;
  status.textContent = t(account.approved ? 'org.verified' : 'org.notVerified', language);
  document.querySelector('[data-org-meta]').textContent = ` ${sampleOrganization.city}`;

  const { active, students } = orgSummary(activities);
  document.querySelector('[data-waiting-count]').textContent = String(waitingCount());
  document.querySelector('[data-stat-active]').textContent = String(active);
  document.querySelector('[data-stat-students]').textContent = String(students);
  document.querySelector('[data-stat-hours]').textContent = String(confirmedHours());
}

function setDecision(id, state) {
  decisions.set(id, state);
  render(lang());
}

/** Vieno mokinio eilutė su mygtukais „Patvirtinti“ ir „Atmesti“ (arba būsena ir „Atšaukti“). */
function personRow(student, language) {
  const state = decisions.get(student.id);
  const row = el('li', `o-person is-${state}`);
  const who = el('div', 'o-person-who');
  who.append(el('strong', '', student.name), el('span', '', student.school));
  const hours = el(
    'span',
    'o-person-hours',
    `${student.hours} ${t('orgs.hoursUnit', language).toLocaleUpperCase()}`,
  );
  const actions = el('div', 'o-person-actions');

  const button = (className, key, next) => {
    const node = el('button', className, t(key, language));
    node.type = 'button';
    node.setAttribute('aria-label', `${t(key, language)}: ${student.name}`);
    node.addEventListener('click', () => setDecision(student.id, next));
    return node;
  };

  if (!canConfirm()) {
    // Nepatvirtinta organizacija mato dalyvius, bet mygtukų „Patvirtinti“ ir „Atmesti“ neturi.
  } else if (state === 'pending') {
    actions.append(
      button('h-btn h-btn-green h-btn-small', 'orgs.confirm', 'confirmed'),
      button('h-btn h-btn-line h-btn-small', 'orgs.reject', 'rejected'),
    );
  } else {
    actions.append(
      el('span', `p-badge p-badge-${state}`, t(`orgs.${state}`, language)),
      button('o-undo', 'orgs.undo', 'pending'),
    );
  }
  row.append(who, hours, actions);
  return row;
}

function renderConfirm(language) {
  const { pending } = sampleOrganization;
  document.querySelector('[data-confirm-meta]').textContent =
    `${pending.title} · ${formatDate(pending.date, language)} · ${pending.address}`;

  const waiting = waitingCount();
  document.querySelector('[data-waiting]').textContent =
    waiting > 0 ? `${waiting} ${t('orgs.waiting', language)}` : t('orgs.allDone', language);
  const confirmAll = document.querySelector('[data-confirm-all]');
  confirmAll.hidden = !canConfirm();
  confirmAll.disabled = waiting === 0;
  const locked = document.querySelector('[data-confirm-locked]');
  locked.hidden = canConfirm();
  locked.textContent = t('org.notVerifiedNote', language);
  document
    .querySelector('[data-people]')
    .replaceChildren(...pending.students.map((s) => personRow(s, language)));
}

/** Veiklų sąrašas: artimiausios viršuje, įvykusios apačioje. */
function renderActivities(language) {
  const list = document.querySelector('[data-org-list]');
  const items = [...activities].sort(
    (a, b) => (a.status === 'past') - (b.status === 'past') || a.date.localeCompare(b.date),
  );
  if (items.length === 0) {
    list.replaceChildren(el('li', 'g-empty', t('org.empty', language)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const row = el('li', 'g-row');
      const main = el('div', 'g-row-main');
      const date = el('time', 'p-small', formatDate(item.date, language));
      date.dateTime = item.date;
      main.append(el('p', 'g-row-title', item.title), date);
      const spots = el(
        'p',
        'g-row-spots',
        t('org.registered', language)
          .replace('{n}', String(item.registered))
          .replace('{m}', String(item.spots)),
      );
      const badge = el(
        'span',
        `p-badge p-badge-${STATUS_BADGE[item.status]}`,
        t(`org.status.${item.status}`, language),
      );
      row.append(main, spots, badge);
      return row;
    }),
  );
}

// ---------- Nauja veikla ----------

/** Užpildo pasirinkimų sąrašą (sritis ar rajonas) dabartine kalba, išlaikydamas pasirinkimą. */
function fillSelect(select, catalog, placeholderKey, language) {
  const value = select.value;
  const first = select.options[0];
  first.textContent = t(placeholderKey, language);
  select.replaceChildren(
    first,
    ...catalogOptions(catalog, language).map(([key, name]) => new Option(name, key)),
  );
  select.value = value;
}

function renderActivityForm(language) {
  const form = document.querySelector('[data-new-activity]');
  fillSelect(form.elements.category, categories, 'orgs.pickCategory', language);
  fillSelect(form.elements.district, districts, 'orgs.pickDistrict', language);
}

/** Atidaro langą, jei adresas baigiasi #nauja-veikla (pvz. paspaudus meniu „Nauja veikla“). */
function openFromHash() {
  if (globalThis.location.hash === '#nauja-veikla') {
    openDialog(document.getElementById('nauja-veikla'));
    // Nuimame #, kad paspaudus meniu punktą dar kartą langas vėl atsidarytų.
    history.replaceState(null, '', globalThis.location.pathname);
  }
}

function setupNewActivity() {
  const dialog = document.getElementById('nauja-veikla');
  setupDialog(dialog);
  const form = document.querySelector('[data-new-activity]');
  form.elements.date.min = todayIso();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = lang();
    const values = Object.fromEntries(new FormData(form));
    const errors = validateActivity(values, todayIso());
    const first = showFormErrors(form, ACTIVITY_FIELDS, errors, language);
    if (first) {
      form.elements[first].focus();
      return;
    }
    // Kuris mygtukas paspaustas: „Išsaugoti juodraštį“ ar „Paskelbti“.
    const draft = event.submitter?.hasAttribute('data-draft') ?? false;
    const title = values.title.trim();
    activities.push({
      id: Math.max(0, ...activities.map((a) => a.id)) + 1,
      title,
      date: values.date,
      registered: 0,
      spots: Number(values.spots),
      status: draft ? 'draft' : 'upcoming',
    });
    form.reset();
    dialog.close();
    render(language);
    flashStatus(
      document.querySelector('[data-activity-status]'),
      `${t(draft ? 'org.drafted' : 'org.published', language)}: ${title}. ${t('demo.local', language)}`,
      8000,
    );
    document.getElementById('veiklos').focus();
  });

  globalThis.addEventListener('hashchange', openFromHash);
}

// ---------- Viskas kartu ----------

function render(language) {
  document.title = t('org.pageTitle', language);
  renderActivityForm(language);
  renderHead(language);
  renderConfirm(language);
  renderActivities(language);
}

document.querySelector('[data-confirm-all]').addEventListener('click', () => {
  for (const [id, state] of decisions) if (state === 'pending') decisions.set(id, 'confirmed');
  render(lang());
});

setupPage({ page: 'skydelis', render });
getCurrentUser().then((user) => {
  if (user?.organizationName) account.name = user.organizationName;
  account.approved = user?.organizationApproved === true;
  render(lang());
});
setupNewActivity();
openFromHash();
