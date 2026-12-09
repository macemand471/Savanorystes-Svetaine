// Organizacijos skydelis (organizacija/index.html): skaičiai, valandų patvirtinimas ir veiklų sąrašas.
// Puslapį mato tik prisijungusi organizacija (žr. guardArea faile layout.js).
// Duomenys kol kas pavyzdiniai (src/data/sampleOrganization.js), kol jų nesaugome duomenų bazėje.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/organization.css';
import { sampleOrganization } from '../data/sampleOrganization.js';
import { t } from './i18n.js';
import { el, setupPage } from './layout.js';
import { formatDate } from './filter.js';

// Žymos spalva pagal veiklos būseną (klasės iš pages.css).
const STATUS_BADGE = { upcoming: 'progress', draft: 'muted', past: 'done' };

// Kiekvieno dalyvio būsena: 'pending', 'confirmed' arba 'rejected'.
const decisions = new Map(sampleOrganization.pending.students.map((s) => [s.id, 'pending']));

const lang = () => document.documentElement.lang;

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
  document.querySelector('[data-org-name]').textContent = sampleOrganization.name;
  document.querySelector('[data-org-status]').textContent = t('org.verified', language);
  document.querySelector('[data-org-meta]').textContent = ` ${sampleOrganization.city}`;

  const { active, students } = orgSummary(sampleOrganization.activities);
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

  if (state === 'pending') {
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
  document.querySelector('[data-confirm-all]').disabled = waiting === 0;
  document
    .querySelector('[data-people]')
    .replaceChildren(...pending.students.map((s) => personRow(s, language)));
}

/** Veiklų sąrašas: artimiausios viršuje, įvykusios apačioje. */
function renderActivities(language) {
  const list = document.querySelector('[data-org-list]');
  const items = [...sampleOrganization.activities].sort(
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

function render(language) {
  document.title = t('org.pageTitle', language);
  renderHead(language);
  renderConfirm(language);
  renderActivities(language);
}

document.querySelector('[data-confirm-all]').addEventListener('click', () => {
  for (const [id, state] of decisions) if (state === 'pending') decisions.set(id, 'confirmed');
  render(lang());
});

setupPage({ page: 'skydelis', render });
