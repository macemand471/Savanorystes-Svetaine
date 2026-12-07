// Organizacijų puslapis: žingsniai, naujos veiklos forma su juodraščiu ir peržiūra,
// valandų patvirtinimas, dažni klausimai ir organizacijos registracija.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/tickets.css';
import '../styles/organizations.css';
import { categories, districts } from '../data/catalog.js';
import { orgPending } from '../data/orgPending.js';
import { t } from './i18n.js';
import { el, flashStatus, setupFaq, setupPage, showFormErrors, todayIso } from './layout.js';
import { catalogOptions, formatDate } from './filter.js';
import { createTicket } from './ticket.js';
import { parseNumber, validateActivity, validateOrganization } from './validate.js';

const STEPS = 4;
const DRAFT_KEY = 'voluntis-activity-draft';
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
const ORG_FIELDS = ['orgName', 'orgCode', 'person', 'email', 'phone'];

// Kiekvieno dalyvio būsena: 'pending', 'confirmed' arba 'rejected'.
const decisions = new Map(orgPending.students.map((s) => [s.id, 'pending']));

const lang = () => document.documentElement.lang;

// ---------- Ženklas ir žingsniai ----------

function renderStamp(language) {
  // textLength HTML'e ištempia tekstą per visą apskritimą.
  document.querySelector('[data-stamp-text]').textContent = t('orgs.stamp', language);
}

function renderSteps(language) {
  const items = [];
  for (let i = 1; i <= STEPS; i++) {
    const li = el('li', 'o-step');
    const num = el('span', 'o-step-num', String(i).padStart(2, '0'));
    num.setAttribute('aria-hidden', 'true');
    li.append(
      num,
      el('h3', '', t(`orgs.step${i}.title`, language)),
      el('p', '', t(`orgs.step${i}.text`, language)),
    );
    items.push(li);
  }
  document.querySelector('[data-steps]').replaceChildren(...items);
}

// ---------- Nauja veikla ----------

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

function activityValues(form) {
  return Object.fromEntries(new FormData(form));
}

function saveDraft() {
  const form = document.querySelector('[data-activity]');
  localStorage.setItem(DRAFT_KEY, JSON.stringify(activityValues(form)));
  flashStatus(document.querySelector('[data-activity-status]'), t('orgs.draftSaved', lang()));
}

/** Jei naršyklėje yra išsaugotas juodraštis, užpildome juo formą. */
function restoreDraft() {
  let draft;
  try {
    draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null');
  } catch {
    draft = null; // sugadintas įrašas – tiesiog jo nenaudojame
  }
  if (!draft || typeof draft !== 'object') return;
  const form = document.querySelector('[data-activity]');
  for (const field of ACTIVITY_FIELDS) {
    if (typeof draft[field] === 'string') form.elements[field].value = draft[field];
  }
  flashStatus(
    document.querySelector('[data-activity-status]'),
    t('orgs.draftRestored', lang()),
    6000,
  );
}

/** Parodo, kaip veikla atrodys mokiniams (tas pats bilietas kaip veiklų puslapyje). */
function showPreview(values) {
  const language = lang();
  const item = {
    id: 0,
    title: { lt: values.title.trim(), en: values.title.trim() },
    category: values.category,
    district: values.district,
    address: values.address.trim(),
    date: values.date,
    time: values.time,
    spots: Number(values.spots),
    hours: parseNumber(values.hours),
    organization: t('orgs.yourOrg', language),
    verified: true,
  };
  document.querySelector('[data-preview-ticket]').replaceChildren(createTicket(item, language));
  document.querySelector('[data-activity]').hidden = true;
  const preview = document.querySelector('[data-preview]');
  preview.hidden = false;
  preview.focus();
}

function setupActivityForm() {
  const form = document.querySelector('[data-activity]');
  const date = form.elements.date;
  date.min = todayIso();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = activityValues(form);
    const errors = validateActivity(values, todayIso());
    const first = showFormErrors(form, ACTIVITY_FIELDS, errors, lang());
    if (first) {
      form.elements[first].focus();
      return;
    }
    showPreview(values);
  });
  document.querySelector('[data-save-draft]').addEventListener('click', saveDraft);
  document.querySelector('[data-edit]').addEventListener('click', () => {
    document.querySelector('[data-preview]').hidden = true;
    form.hidden = false;
    form.elements.title.focus();
  });
  restoreDraft();
}

// ---------- Valandų patvirtinimas ----------

function pendingCount() {
  return [...decisions.values()].filter((state) => state === 'pending').length;
}

function setDecision(id, state) {
  decisions.set(id, state);
  renderPeople(lang());
}

function renderPeople(language) {
  document.querySelector('[data-confirm-title]').textContent = orgPending.activity[language];
  document.querySelector('[data-confirm-meta]').textContent =
    `${formatDate(orgPending.date, language)} · ${orgPending.address}`;

  const waiting = pendingCount();
  document.querySelector('[data-waiting]').textContent =
    waiting > 0 ? `${waiting} ${t('orgs.waiting', language)}` : t('orgs.allDone', language);
  document.querySelector('[data-confirm-all]').disabled = waiting === 0;

  const list = document.querySelector('[data-people]');
  list.replaceChildren(
    ...orgPending.students.map((student) => {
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

      if (state === 'pending') {
        const yes = el('button', 'h-btn h-btn-green h-btn-small', t('orgs.confirm', language));
        yes.type = 'button';
        yes.setAttribute('aria-label', `${t('orgs.confirm', language)}: ${student.name}`);
        yes.addEventListener('click', () => setDecision(student.id, 'confirmed'));
        const no = el('button', 'h-btn h-btn-line h-btn-small', t('orgs.reject', language));
        no.type = 'button';
        no.setAttribute('aria-label', `${t('orgs.reject', language)}: ${student.name}`);
        no.addEventListener('click', () => setDecision(student.id, 'rejected'));
        actions.append(yes, no);
      } else {
        const undo = el('button', 'o-undo', t('orgs.undo', language));
        undo.type = 'button';
        undo.setAttribute('aria-label', `${t('orgs.undo', language)}: ${student.name}`);
        undo.addEventListener('click', () => setDecision(student.id, 'pending'));
        actions.append(el('span', `p-badge p-badge-${state}`, t(`orgs.${state}`, language)), undo);
      }
      row.append(who, hours, actions);
      return row;
    }),
  );
}

function setupConfirmAll() {
  document.querySelector('[data-confirm-all]').addEventListener('click', () => {
    for (const [id, state] of decisions) if (state === 'pending') decisions.set(id, 'confirmed');
    renderPeople(lang());
  });
}

// ---------- Registracija ----------

function setupRegister() {
  const form = document.querySelector('[data-register]');
  const status = document.querySelector('[data-register-status]');
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const errors = validateOrganization(Object.fromEntries(new FormData(form)));
    const first = showFormErrors(form, ORG_FIELDS, errors, lang());
    status.textContent = '';
    if (first) {
      form.elements[first].focus();
      return;
    }
    // Serverio dar nėra, todėl niekur nesiunčiame ir sąžiningai tai parašome.
    status.textContent = t('orgs.submitted', lang());
    form.reset();
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'orgs.faq', 5);

function render(language) {
  document.title = t('orgs.pageTitle', language);
  const form = document.querySelector('[data-activity]');
  fillSelect(form.elements.category, categories, 'orgs.pickCategory', language);
  fillSelect(form.elements.district, districts, 'orgs.pickDistrict', language);
  renderStamp(language);
  renderSteps(language);
  renderPeople(language);
  renderFaq(language);
}

setupPage({ page: 'organizacijoms', render });
setupActivityForm();
setupConfirmAll();
setupRegister();
