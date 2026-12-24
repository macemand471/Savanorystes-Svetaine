// Organizacijos skydelis (organizacija/index.html): skaičiai, kur laukia valandų patvirtinimas,
// ir organizacijos veiklų sąrašas. Puslapį mato tik prisijungusi organizacija (žr. guardArea faile layout.js).
// Nauja veikla kuriama ir redaguojama puslapyje /organizacija/nauja-veikla (organizationNew.js),
// viena veikla su dalyviais – /organizacija/veikla?id=5 (organizationActivity.js),
// visų veiklų valandos tvirtinamos puslapyje /organizacija/valandos (organizationHours.js).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/tickets.css';
import '../styles/organization.css';
import { t } from './i18n.js';
import { el, flashStatus, getCurrentUser, icon, setupPage } from './layout.js';
import { formatDate } from './filter.js';
import { countUp, prefersReducedMotion } from './motion.js';
import {
  fetchOrgActivities,
  orgListStatus,
  orgSummary,
  sendActivityAction,
  sortOrgActivities,
  STATUS_BADGE,
} from './orgActivities.js';
import { activityProgress, fetchHours, hoursSummary } from './orgHours.js';
import { dateBlock } from './orgPeople.js';

const lang = () => document.documentElement.lang;

// Organizacijos veiklos iš duomenų bazės. listState: 'loading' (dar kraunama), 'ready',
// 'error' (serveris nepasiekiamas) arba 'migration' (serveryje dar nepaleista migracija 006).
let activities = [];
let listState = 'loading';
// Įvykusios veiklos su dalyviais (valandų tvirtinimui). Kol neatėjo – tuščias sąrašas.
let finished = [];

/** Iš naujo pasiima veiklas iš serverio. */
async function reloadActivities() {
  const result = await fetchOrgActivities();
  if (result === null) {
    listState = 'error';
    return;
  }
  activities = result.activities;
  listState = result.needsMigration ? 'migration' : 'ready';
  // Valandų duomenys – tik skaičiams ir „Laukia patvirtinimo“ kortelei, todėl klaida čia nesvarbi.
  finished = (await fetchHours())?.activities ?? [];
}

// Prisijungusios organizacijos duomenys iš serverio (/api/vartotojas.php).
// Kol jie neatėjo, laikome, kad organizacija dar nepatvirtinta.
// rejectionReason – jei komanda prašymą atmetė, jos parašyta priežastis (kitaip null).
const account = { name: '', approved: false, rejectionReason: null };

/** Organizacijos būsenos ženklelis: patvirtinta, atmesta arba laukia. */
function accountState() {
  if (account.approved) return { badge: 'confirmed', key: 'org.verified' };
  if (account.rejectionReason) return { badge: 'rejected', key: 'org.rejected' };
  return { badge: 'pending', key: 'org.notVerified' };
}

function renderHead(language) {
  document.querySelector('[data-org-name]').textContent = account.name;
  const status = document.querySelector('[data-org-status]');
  const state = accountState();
  status.className = `p-badge p-badge-${state.badge}`;
  status.textContent = t(state.key, language);
  document.querySelector('[data-org-meta]').textContent = ' Vilnius';

  const { active, students } = orgSummary(activities);
  const hours = hoursSummary(finished);
  document.querySelector('[data-waiting-count]').textContent = String(hours.waiting);
  document.querySelector('[data-stat-active]').textContent = String(active);
  document.querySelector('[data-stat-students]').textContent = String(students);
  document.querySelector('[data-stat-hours]').textContent = hours.hours.toLocaleString(
    language === 'en' ? 'en-GB' : 'lt-LT',
  );
}

/** Skaičiai tamsioje kortelėje „suskaičiuoja“ nuo nulio, kai duomenys atkeliauja. */
function animateNumbers() {
  if (prefersReducedMotion()) return;
  document
    .querySelectorAll('[data-waiting-count], .p-hero .p-stats dd')
    .forEach((node, i) => countUp(node, { delay: 100 + i * 80 }));
  const waitingList = document.querySelector('[data-waiting-list]');
  waitingList.classList.add('is-entering');
  setTimeout(() => waitingList.classList.remove('is-entering'), 1500);
}

/**
 * „Laukia patvirtinimo“: įvykusios veiklos, kuriose dar yra nepatvirtintų mokinių.
 * Kiekviena eilutė veda į tos veiklos puslapį. Jei nieko nelaukia – rami žinutė su varnele.
 */
function renderWaiting(language) {
  const list = document.querySelector('[data-waiting-list]');
  if (listState === 'loading') {
    list.replaceChildren(); // kol kraunama, nerodome nei sąrašo, nei „nieko nelaukia“
    return;
  }
  const waiting = finished.filter((a) => activityProgress(a).waiting > 0).slice(0, 3);
  if (waiting.length === 0) {
    const item = el('li', 'og-waiting-empty');
    item.append(icon('check', 'h-icon og-waiting-check'), t('org.nothingWaiting', language));
    list.replaceChildren(item);
    return;
  }
  list.replaceChildren(
    ...waiting.map((activity, i) => {
      const item = el('li');
      item.style.setProperty('--i', String(i));
      const link = el('a', 'og-waiting-item');
      link.href = activityUrl(activity);
      const text = el('span', 'og-waiting-text');
      text.append(
        el('strong', '', activity.title),
        el('span', 'p-small', formatDate(activity.date, language)),
      );
      link.append(
        dateBlock(activity, language, 'g-row-date'),
        text,
        el(
          'span',
          'p-badge p-badge-pending',
          t('hours.waitingN', language).replace('{n}', String(activityProgress(activity).waiting)),
        ),
        icon('chevron', 'h-icon og-waiting-arrow'),
      );
      item.append(link);
      return item;
    }),
  );
}

/** Mažas mygtukas veiklos eilutėje. Ekrano skaitytuvui – kartu su veiklos pavadinimu. */
function rowButton(className, key, item, onClick, language) {
  const label = t(key, language);
  const button = el('button', className, label);
  button.type = 'button';
  button.setAttribute('aria-label', `${label}: ${item.title}`);
  button.addEventListener('click', onClick);
  return button;
}

/** Veiklos puslapis: informacija, užsirašę mokiniai ir valandų patvirtinimas. */
const activityUrl = (item) => `/organizacija/veikla?id=${item.id}`;

/** „Žmonės ir valandos“ – nuoroda į veiklos puslapį (juodraštis žmonių dar neturi – „Peržiūrėti“). */
function openLink(item, status, language) {
  const label = t(status === 'draft' ? 'oa.openDraft' : 'oa.open', language);
  const link = el('a', 'h-btn h-btn-dark h-btn-small', label);
  link.href = activityUrl(item);
  link.setAttribute('aria-label', `${label}: ${item.title}`);
  return link;
}

/** „Redaguoti“ – nuoroda į formos puslapį su veiklos id (?id=5). */
function editLink(item, language) {
  const link = el('a', 'h-btn h-btn-line h-btn-small', t('org.edit', language));
  link.href = `/organizacija/nauja-veikla?id=${item.id}`;
  link.setAttribute('aria-label', `${t('org.edit', language)}: ${item.title}`);
  return link;
}

/**
 * Paklausia toje pačioje eilutėje „Ar tikrai?“ (be naršyklės lango).
 * „Taip“ – iškviečia onYes, „Ne“ – grąžina įprastus mygtukus.
 */
function askInRow(actions, item, { askKey, yesKey, onYes }, language) {
  const yes = rowButton('h-btn h-btn-small g-danger', yesKey, item, onYes, language);
  const no = rowButton(
    'h-btn h-btn-line h-btn-small',
    'org.no',
    item,
    () => render(lang()),
    language,
  );
  actions.replaceChildren(el('p', 'g-row-ask', t(askKey, language)), yes, no);
  no.focus();
}

/** Po veikla: nuoroda į veiklos puslapį; juodraščiui – „Paskelbti“, „Redaguoti“, „Ištrinti“; artėjančiai – „Redaguoti“, „Atšaukti“. */
function rowActions(item, status, language) {
  const actions = el('div', 'g-row-actions');
  actions.append(openLink(item, status, language));
  // Veiksmas serveryje, tada sąrašas iš naujo ir pranešimas (pvz. „Veikla paskelbta“).
  const run = (action, key) => runAction(action, item, key);
  if (status === 'draft') {
    actions.append(
      rowButton(
        'h-btn h-btn-green h-btn-small',
        'org.publish',
        item,
        () => run('publish', 'org.published'),
        language,
      ),
      editLink(item, language),
      rowButton(
        'g-link',
        'org.delete',
        item,
        () =>
          askInRow(
            actions,
            item,
            {
              askKey: 'org.deleteAsk',
              yesKey: 'org.deleteYes',
              onYes: () => run('delete', 'org.deleted'),
            },
            language,
          ),
        language,
      ),
    );
  } else if (status === 'upcoming') {
    actions.append(
      editLink(item, language),
      rowButton(
        'g-link',
        'org.cancel',
        item,
        () =>
          askInRow(
            actions,
            item,
            {
              askKey: 'org.cancelAsk',
              yesKey: 'org.cancelYes',
              onYes: () => run('cancel', 'org.cancelled'),
            },
            language,
          ),
        language,
      ),
    );
  } else if (status === 'cancelled') {
    actions.append(
      rowButton('g-link', 'org.restore', item, () => run('restore', 'org.restored'), language),
    );
  }
  return actions;
}

/** Kai veiklų dar nėra: paaiškinimas ir didelis mygtukas pirmai veiklai sukurti. */
function emptyListItem(language) {
  const item = el('li', 'g-empty o-empty');
  item.append(
    el('p', 'o-empty-title', t('org.emptyTitle', language)),
    el('p', '', t('org.empty', language)),
  );
  // Kol serveris neparuoštas, kurti nėra kur, todėl mygtuko nerodome.
  if (listState === 'ready') {
    const link = el('a', 'h-btn h-btn-yellow', t('org.firstActivity', language));
    link.href = '/organizacija/nauja-veikla';
    item.append(link);
  }
  return item;
}

/** Pranešimas virš sąrašo, kai veiklų nepavyko gauti arba serveris dar neparuoštas. */
const LIST_NOTES = {
  loading: 'org.loading',
  error: 'org.loadFailed',
  migration: 'org.needsMigration',
};

let listEntered = false;

/** Veiklų sąrašas: juodraščiai ir artėjančios viršuje, įvykusios ir atšauktos apačioje. */
function renderActivities(language) {
  const list = document.querySelector('[data-org-list]');
  const note = document.querySelector('[data-list-note]');
  note.hidden = !LIST_NOTES[listState];
  note.textContent = LIST_NOTES[listState] ? t(LIST_NOTES[listState], language) : '';
  document.querySelector('[data-public-note]').hidden = account.approved;
  if (listState === 'loading') {
    list.replaceChildren();
    return;
  }
  const items = sortOrgActivities(activities);
  if (items.length === 0) {
    list.replaceChildren(emptyListItem(language));
    return;
  }
  // Eilutės „įskrenda“ tik pirmą kartą, o ne po kiekvieno veiksmo.
  if (!listEntered) {
    listEntered = true;
    list.classList.add('is-entering');
    setTimeout(() => list.classList.remove('is-entering'), 1500);
  }
  list.replaceChildren(
    ...items.map((item, i) => {
      const status = orgListStatus(item);
      const row = el('li', `g-row is-${status}`);
      row.style.setProperty('--i', String(i));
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
        `p-badge p-badge-${STATUS_BADGE[status]}`,
        t(`org.status.${status}`, language),
      );
      row.append(
        dateBlock(item, language, 'g-row-date'),
        main,
        spots,
        badge,
        rowActions(item, status, language),
      );
      return row;
    }),
  );
}

/** Atlieka veiksmą su veikla serveryje ir parodo, kaip sekėsi. */
async function runAction(action, item, key) {
  try {
    const { status } = await sendActivityAction(action, { id: item.id });
    await reloadActivities();
    if (status === 200) announce(key, item);
    else announce('org.actionFailed', item);
  } catch {
    announce('org.actionFailed', item);
  }
}

/** Perpiešia puslapį ir parodo pranešimą virš sąrašo, pvz. „Veikla paskelbta: …“. */
function announce(key, item) {
  const language = lang();
  render(language);
  flashStatus(
    document.querySelector('[data-activity-status]'),
    `${t(key, language)}: ${item.title}`,
    8000,
  );
  document.getElementById('veiklos').focus();
}

// ---------- Viskas kartu ----------

function render(language) {
  document.title = t('org.pageTitle', language);
  renderHead(language);
  renderWaiting(language);
  renderActivities(language);
}

// Seni adresai /organizacija#nauja-veikla (meniu punktas anksčiau atidarydavo langą) veda į naują puslapį.
if (globalThis.location.hash === '#nauja-veikla') {
  globalThis.location.replace('/organizacija/nauja-veikla');
}

setupPage({ page: 'skydelis', render });
getCurrentUser().then(async (user) => {
  if (user?.organizationName) account.name = user.organizationName;
  account.approved = user?.organizationApproved === true;
  account.rejectionReason = user?.organizationRejectionReason ?? null;
  render(lang());
  await reloadActivities();
  render(lang());
  animateNumbers();
});
