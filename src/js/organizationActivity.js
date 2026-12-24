// Vienos veiklos puslapis organizacijai (organizacija/veikla.html?id=5): veiklos informacija,
// užsirašę mokiniai ir jų valandų patvirtinimas. Atidaromas iš skydelio.
// Dalyvių eilutės ir taisyklių langas – orgPeople.js (tas pats kaip puslapyje „Patvirtinti valandas“).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/tickets.css';
import '../styles/organization.css';
import { categories, districts } from '../data/catalog.js';
import { t } from './i18n.js';
import { el, getCurrentUser, setupPage } from './layout.js';
import { formatDate } from './filter.js';
import { orgListStatus, STATUS_BADGE } from './orgActivities.js';
import { activityProgress, fetchActivityPeople, hoursSummary } from './orgHours.js';
import { numberText, setupPeople } from './orgPeople.js';

const lang = () => document.documentElement.lang;
const find = (name) => document.querySelector(`[data-oa-${name}]`);

const activityId = Number(new URLSearchParams(globalThis.location.search).get('id')) || null;

// Veikla su dalyviais (kol neatėjo – null) ir kaip sekėsi ją gauti: 'loading', 'ready', 'notFound', 'loadFailed'.
let activity = null;
let pageState = 'loading';
// Kodėl serveris dalyvių nerodo ('draft', 'cancelled', 'old', 'notApproved', 'migration') arba null.
let hidden = null;
// Ar jau galima tvirtinti valandas: organizacija patvirtinta ir veikla įvyko (sprendžia serveris).
let canDecide = false;

async function load() {
  const result = activityId === null ? 'notFound' : await fetchActivityPeople(activityId);
  if (result === null || result === 'notFound') {
    pageState = result ?? 'loadFailed';
    return;
  }
  ({ activity, hidden, canDecide } = result);
  people.setNeedsRules(result.needsRules);
  pageState = 'ready';
}

/** Data ir laikas: „2026 m. gruodžio 28 d., 10:00“. */
const whenText = (language) => `${formatDate(activity.date, language)}, ${activity.time}`;

function renderHead(language) {
  const status = orgListStatus(activity);
  const badge = find('status');
  badge.className = `p-badge p-badge-${STATUS_BADGE[status]}`;
  badge.textContent = t(`org.status.${status}`, language);
  find('title').textContent = activity.title;
  find('when').textContent = whenText(language);

  find('registered').textContent = String(activity.registered);
  find('spots').textContent = t('oa.registered', language).replace('{m}', String(activity.spots));
  // Kol tvirtinti negalima, visi šie skaičiai būtų nuliai arba klaidintų.
  find('stats').hidden = !canDecide;
  const progress = activityProgress(activity);
  find('waiting').textContent = String(progress.waiting);
  find('confirmed').textContent = String(progress.confirmed);
  find('hours').textContent = numberText(hoursSummary([activity]).hours, language);
}

function renderPeople(language) {
  const box = find('people');
  const empty = activity.participants.length === 0;
  find('hint').hidden = hidden !== null || empty;
  find('hint').textContent = t(canDecide ? 'oa.peopleDecide' : 'oa.peopleUpcoming', language);
  find('privacy').hidden = empty;
  if (hidden !== null || empty) {
    const emptyKey = canDecide ? 'hours.nobodyCame' : 'oa.nobodyYet';
    const hiddenKey = hidden === 'migration' ? 'hours.needsMigration' : `oa.hidden.${hidden}`;
    box.replaceChildren(el('p', 'vh-none', t(hidden === null ? emptyKey : hiddenKey, language)));
    return;
  }
  box.replaceChildren(...people.renderPeople(activity, language));
}

/** Veiklos informacija: pavadinimas – reikšmė. Tušti laukai praleidžiami. */
function renderFacts(language) {
  const place = `${activity.address}, ${districts[activity.district]?.[language] ?? activity.district}`;
  const facts = [
    ['oa.when', whenText(language)],
    ['oa.where', place],
    ['oa.hours', `${numberText(activity.hours, language)} ${t('orgs.hoursUnit', language)}`],
    ['oa.spots', String(activity.spots)],
    ['oa.area', categories[activity.category]?.[language] ?? activity.category],
    ['oa.description', activity.description],
  ].filter(([, value]) => value);
  find('facts').replaceChildren(
    ...facts.map(([key, value]) => {
      const row = el('div');
      row.append(el('dt', '', t(key, language)), el('dd', '', value));
      return row;
    }),
  );
  // Redaguoti galima tik juodraštį ir dar neįvykusią veiklą (kaip skydelyje).
  const edit = find('edit');
  edit.hidden = !['draft', 'upcoming'].includes(orgListStatus(activity));
  edit.href = `/organizacija/nauja-veikla?id=${activity.id}`;
}

function render(language) {
  const ready = pageState === 'ready';
  document.title = ready ? `${activity.title} – Voluntis` : t('oa.pageTitle', language);
  document.querySelectorAll('[data-oa-content]').forEach((node) => (node.hidden = !ready));
  find('note').hidden = ready;
  find('note').textContent = ready ? '' : t(`oa.${pageState}`, language);
  people.renderRules(language);
  if (!ready) return;
  renderHead(language);
  renderPeople(language);
  renderFacts(language);
}

const people = setupPeople({
  canDecide: () => canDecide,
  getActivities: () => [activity],
  setActivities: ([next]) => {
    activity = next;
    render(lang());
  },
  waitingKey: 'oa.signedUp',
  list: find('people'),
  status: find('announce'),
  error: find('error'),
});

setupPage({ page: 'skydelis', render });
getCurrentUser().then(async (user) => {
  if (!user) return; // guardArea jau nukreipia į prisijungimą
  await load();
  render(lang());
});
