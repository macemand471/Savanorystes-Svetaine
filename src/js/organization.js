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
import {
  ACTIVITY_FIELDS,
  addOrgActivity,
  deleteOrgDraft,
  loadOrgActivities,
  orgListStatus,
  orgSummary,
  publishOrgActivity,
  setOrgActivityCancelled,
  updateOrgActivity,
} from './orgActivities.js';

// Žymos spalva pagal veiklos būseną (klasės iš pages.css).
const STATUS_BADGE = { upcoming: 'progress', draft: 'muted', past: 'done', cancelled: 'rejected' };

// Kiekvieno dalyvio būsena: 'pending', 'confirmed' arba 'rejected'.
const decisions = new Map(sampleOrganization.pending.students.map((s) => [s.id, 'pending']));

const lang = () => document.documentElement.lang;

// Prisijungusios organizacijos duomenys iš serverio (/api/vartotojas.php).
// Kol jie neatėjo, rodome pavyzdinį pavadinimą ir laikome, kad organizacija dar nepatvirtinta.
// rejectionReason – jei komanda prašymą atmetė, jos parašyta priežastis (kitaip null).
const account = { name: sampleOrganization.name, approved: false, rejectionReason: null };

/** Valandas tvirtinti gali tik komandos patvirtinta organizacija (serveris tai tikrins taip pat). */
const canConfirm = () => account.approved;

/** Organizacijos būsenos ženklelis: patvirtinta, atmesta arba laukia. */
function accountState() {
  if (account.approved) return { badge: 'confirmed', key: 'org.verified' };
  if (account.rejectionReason) return { badge: 'rejected', key: 'org.rejected' };
  return { badge: 'pending', key: 'org.notVerified' };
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
  const state = accountState();
  status.className = `p-badge p-badge-${state.badge}`;
  status.textContent = t(state.key, language);
  document.querySelector('[data-org-meta]').textContent = ` ${sampleOrganization.city}`;

  const { active, students } = orgSummary(loadOrgActivities());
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
  // Atmestai organizacijai parodome komandos parašytą priežastį (per textContent).
  locked.textContent = account.rejectionReason
    ? `${t('org.rejectedNote', language)} ${account.rejectionReason}`
    : t('org.notVerifiedNote', language);
  document
    .querySelector('[data-people]')
    .replaceChildren(...pending.students.map((s) => personRow(s, language)));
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

/** Po veikla: juodraščiui – „Paskelbti“, „Redaguoti“, „Ištrinti“; artėjančiai – „Redaguoti“, „Atšaukti“. */
function rowActions(item, status, language) {
  const actions = el('div', 'g-row-actions');
  const done = (key) => announce(key, item);
  if (status === 'draft') {
    actions.append(
      rowButton(
        'h-btn h-btn-green h-btn-small',
        'org.publish',
        item,
        () => {
          publishOrgActivity(item.id);
          done('org.published');
        },
        language,
      ),
      rowButton('h-btn h-btn-line h-btn-small', 'org.edit', item, () => openEdit(item), language),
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
              onYes: () => {
                deleteOrgDraft(item.id);
                done('org.deleted');
              },
            },
            language,
          ),
        language,
      ),
    );
  } else if (status === 'upcoming') {
    actions.append(
      rowButton('h-btn h-btn-line h-btn-small', 'org.edit', item, () => openEdit(item), language),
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
              onYes: () => {
                setOrgActivityCancelled(item.id, true);
                done('org.cancelled');
              },
            },
            language,
          ),
        language,
      ),
    );
  } else if (status === 'cancelled') {
    actions.append(
      rowButton(
        'g-link',
        'org.restore',
        item,
        () => {
          setOrgActivityCancelled(item.id, false);
          done('org.restored');
        },
        language,
      ),
    );
  }
  return actions;
}

/** Veiklų sąrašas: juodraščiai ir artėjančios viršuje, įvykusios ir atšauktos apačioje. */
function renderActivities(language) {
  const list = document.querySelector('[data-org-list]');
  const order = { draft: 0, upcoming: 0, past: 1, cancelled: 2 };
  const items = loadOrgActivities().sort(
    (a, b) => order[orgListStatus(a)] - order[orgListStatus(b)] || a.date.localeCompare(b.date),
  );
  if (items.length === 0) {
    list.replaceChildren(el('li', 'g-empty', t('org.empty', language)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const status = orgListStatus(item);
      const row = el('li', `g-row is-${status}`);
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
      row.append(main, spots, badge, rowActions(item, status, language));
      return row;
    }),
  );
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

// Kuri veikla redaguojama (null – kuriama nauja).
let editing = null;

/**
 * Lango antraštė ir mygtukai pagal tai, ką darome:
 * nauja veikla – „Išsaugoti juodraštį“ ir „Paskelbti“; juodraščio redagavimas – tie patys;
 * paskelbtos veiklos redagavimas – tik „Išsaugoti pakeitimus“.
 */
function setDialogMode(language) {
  const dialog = document.getElementById('nauja-veikla');
  const heading = dialog.querySelector('h2');
  const draftButton = dialog.querySelector('[data-draft]');
  const mainButton = dialog.querySelector('[data-publish]');
  const published = editing?.status === 'upcoming';
  // data-i18n keičiame kartu, kad perjungus kalbą tekstas liktų teisingas.
  heading.dataset.i18n = editing ? 'org.editTitle' : 'org.newActivity';
  mainButton.dataset.i18n = published ? 'org.saveChanges' : 'orgs.publish';
  heading.textContent = t(heading.dataset.i18n, language);
  mainButton.textContent = t(mainButton.dataset.i18n, language);
  draftButton.hidden = published;
}

function openNew() {
  editing = null;
  document.querySelector('[data-new-activity]').reset();
  setDialogMode(lang());
  openDialog(document.getElementById('nauja-veikla'));
}

/** Atidaro langą su veiklos duomenimis. Pavyzdinės veiklos dalies laukų neturi – juos reikės užpildyti. */
function openEdit(item) {
  editing = item;
  const form = document.querySelector('[data-new-activity]');
  form.reset();
  for (const field of ACTIVITY_FIELDS) {
    const value = item[field];
    if (value === undefined) continue;
    form.elements[field].value =
      field === 'hours' ? value.toLocaleString(lang() === 'en' ? 'en-GB' : 'lt-LT') : String(value);
  }
  showFormErrors(form, ACTIVITY_FIELDS, {}, lang());
  setDialogMode(lang());
  openDialog(document.getElementById('nauja-veikla'));
}

/** Atidaro langą, jei adresas baigiasi #nauja-veikla (pvz. paspaudus meniu „Nauja veikla“). */
function openFromHash() {
  if (globalThis.location.hash === '#nauja-veikla') {
    openNew();
    // Nuimame #, kad paspaudus meniu punktą dar kartą langas vėl atsidarytų.
    history.replaceState(null, '', globalThis.location.pathname);
  }
}

function setupActivityDialog() {
  const dialog = document.getElementById('nauja-veikla');
  setupDialog(dialog);
  // Mygtukas „Įkelti naują veiklą“ visada atidaro tuščią langą (ne paskutinį redaguotą).
  document.querySelectorAll('[data-open="nauja-veikla"]').forEach((button) => {
    button.addEventListener('click', () => {
      editing = null;
      document.querySelector('[data-new-activity]').reset();
      setDialogMode(lang());
    });
  });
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
    // Kuris mygtukas paspaustas: „Išsaugoti juodraštį“ ar „Paskelbti“ / „Išsaugoti pakeitimus“.
    const draft = event.submitter?.hasAttribute('data-draft') ?? false;
    let activity;
    let key;
    if (editing) {
      const publish = editing.status === 'draft' && !draft;
      activity = updateOrgActivity(editing.id, values, publish);
      key = publish ? 'org.published' : 'org.saved';
    } else {
      activity = addOrgActivity(values, draft);
      key = draft ? 'org.drafted' : 'org.published';
    }
    editing = null;
    form.reset();
    dialog.close();
    announce(key, activity);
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
  account.rejectionReason = user?.organizationRejectionReason ?? null;
  render(lang());
});
setupActivityDialog();
openFromHash();
