// Organizacijos puslapis „Nauja veikla“ (organizacija/nauja-veikla.html).
// Forma iš trijų žingsnių, o šalia – gyva peržiūra: taip veiklą matys mokiniai veiklų puslapyje.
// Su ?id=5 tas pats puslapis redaguoja jau sukurtą veiklą. Išsaugoma serveryje (orgActivities.js).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organizations.css';
import '../styles/tickets.css';
import '../styles/organization.css';
import { categories, districts } from '../data/catalog.js';
import { t } from './i18n.js';
import { getCurrentUser, setupPage, showFormErrors, todayIso } from './layout.js';
import { catalogOptions } from './filter.js';
import { createTicket } from './ticket.js';
import { validateActivity } from './validate.js';
import { replayClass } from './motion.js';
import { setupPlacePicker } from './placePicker.js';
import {
  ACTIVITY_FIELDS,
  activityPayload,
  fetchOrgActivities,
  previewItem,
  saveErrorKey,
  sendActivityAction,
} from './orgActivities.js';

const lang = () => document.documentElement.lang;
const form = document.querySelector('[data-new-activity]');

// Kurią veiklą redaguojame (null – kuriama nauja). Redaguojamos veiklos id ateina iš adreso ?id=5.
const editId = Number(new URLSearchParams(globalThis.location.search).get('id')) || null;
let editing = null;
// Kas nutiko: null (dar pildoma), 'published', 'drafted' arba 'saved' – tada rodoma „Atlikta“ kortelė.
let doneKey = null;
// Pranešimo virš formos raktas (null – nėra), pvz. 'nv.loading' arba 'nv.notFound'.
let note = null;
let account = { name: '', approved: false, isAdmin: false };

// ---------- Gyva peržiūra ----------

function renderPreview(language) {
  const values = Object.fromEntries(new FormData(form));
  const item = previewItem(values, language, account.name, account.approved);
  document.querySelector('[data-preview]').replaceChildren(createTicket(item, language));
}

// ---------- Žingsnių juosta ----------

/** Ar visi žingsnio laukai užpildyti (tada žingsnis juostoje gauna varnelę). */
function stepFilled(fieldset) {
  // Paslėpti laukai (vieta žemėlapyje) nebūtini, todėl jų netikriname.
  return [...fieldset.querySelectorAll('input:not([type="hidden"]), select, textarea')].every(
    (field) => field.value.trim() !== '',
  );
}

function renderProgress() {
  for (const fieldset of form.querySelectorAll('[data-step]')) {
    const filled = stepFilled(fieldset);
    const pill = form.querySelector(`[data-progress-step="${fieldset.dataset.step}"]`);
    // Kai žingsnis ką tik užpildytas, varnelė „užspaudžiama“.
    if (filled && !pill.classList.contains('is-filled')) replayClass(pill, 'is-new');
    pill.classList.toggle('is-filled', filled);
    fieldset.classList.toggle('is-filled', filled);
  }
}

// Kuris žingsnis dabar pildomas – jo numeris juostoje paryškinamas.
form.addEventListener('focusin', (event) => {
  const step = event.target.closest('[data-step]')?.dataset.step;
  for (const pill of form.querySelectorAll('[data-progress-step]')) {
    pill.classList.toggle('is-current', pill.dataset.progressStep === step);
  }
});

form.addEventListener('input', () => {
  renderProgress();
  renderPreview(lang());
  replayClass(document.querySelector('[data-preview]'), 'is-tick');
});

// ---------- Forma ----------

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

/** Antraštė ir mygtukai: nauja veikla / juodraštis – „Išsaugoti juodraštį“ ir „Paskelbti“,
 *  paskelbtos veiklos redagavimas – tik „Išsaugoti pakeitimus“. */
function renderMode(language) {
  const published = editing?.status === 'upcoming';
  const heading = document.querySelector('[data-nv-title]');
  heading.dataset.i18n = editing ? 'org.editTitle' : 'nv.title';
  heading.textContent = t(heading.dataset.i18n, language);
  const main = form.querySelector('[data-publish]');
  main.dataset.i18n = published ? 'org.saveChanges' : 'orgs.publish';
  main.textContent = t(main.dataset.i18n, language);
  form.querySelector('[data-draft]').hidden = published;
}

/** Įrašo veiklos duomenis į formą (redaguojant). */
function fillForm(item) {
  if (item.lat != null && item.lng != null) place.setPlace(item.lat, item.lng);
  for (const field of ACTIVITY_FIELDS) {
    const value = item[field];
    if (value === undefined) continue;
    form.elements[field].value =
      field === 'hours' ? value.toLocaleString(lang() === 'en' ? 'en-GB' : 'lt-LT') : String(value);
    // Gražūs pasirinkimų sąrašai (select.js) atsinaujina per „change“.
    form.elements[field].dispatchEvent(new Event('change'));
  }
}

function renderDone(language) {
  const done = document.querySelector('[data-nv-done]');
  // Forma slepiama, kai jau išsaugota arba kai rodomas pranešimas (kraunama, veikla nerasta).
  document.querySelector('[data-nv-editor]').hidden = doneKey !== null || note !== null;
  done.hidden = doneKey === null;
  if (doneKey === null) return;
  document.querySelector('[data-nv-done-title]').textContent = t(`nv.done.${doneKey}`, language);
  // Paskelbta, bet organizacija dar nepatvirtinta – primename, kad mokiniai pamatys vėliau.
  const textKey =
    doneKey === 'published' && !account.approved ? 'nv.doneText.waiting' : `nv.doneText.${doneKey}`;
  document.querySelector('[data-nv-done-text]').textContent = t(textKey, language);
}

/** Pranešimas virš formos: kraunama, veikla nerasta ar serveris dar neparuoštas. */
function renderNote(language) {
  const box = document.querySelector('[data-nv-note]');
  box.hidden = note === null;
  box.textContent = note ? t(note, language) : '';
  const adminNote = document.querySelector('[data-admin-note]');
  adminNote.hidden = !account.isAdmin;
  adminNote.textContent = t('nv.errorRole', language);
  document.querySelector('[data-public-note]').hidden =
    account.approved || account.isAdmin || doneKey !== null;
}

function render(language) {
  document.title = t(editing ? 'nv.editPageTitle' : 'nv.pageTitle', language);
  fillSelect(form.elements.category, categories, 'orgs.pickCategory', language);
  fillSelect(form.elements.district, districts, 'orgs.pickDistrict', language);
  renderMode(language);
  renderNote(language);
  renderDone(language);
  renderProgress();
  renderPreview(language);
  place.render();
}

let sending = false;
form.elements.date.min = todayIso();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (sending) return; // antras paspaudimas, kol laukiame serverio
  const language = lang();
  const formStatus = form.querySelector('[data-form-status]');
  const values = Object.fromEntries(new FormData(form));
  const errors = validateActivity(values, todayIso());
  const first = showFormErrors(form, ACTIVITY_FIELDS, errors, language);
  formStatus.textContent = '';
  if (first) {
    form.elements[first].focus();
    return;
  }
  // Kuris mygtukas paspaustas: „Išsaugoti juodraštį“ ar „Paskelbti“ / „Išsaugoti pakeitimus“.
  const draft = event.submitter?.hasAttribute('data-draft') ?? false;
  const fields = activityPayload(values);
  const publish = editing ? editing.status === 'draft' && !draft : !draft;
  const request = editing
    ? sendActivityAction('update', { id: editing.id, publish, ...fields })
    : sendActivityAction('create', { draft, ...fields });

  sending = true;
  try {
    const { status, data } = await request;
    if (status === 422 && data.errors) {
      // Serveris rado klaidų (pvz. data jau praėjo) – parodome jas prie laukų.
      const firstServer = showFormErrors(form, ACTIVITY_FIELDS, data.errors, language);
      if (firstServer) form.elements[firstServer].focus();
      return;
    }
    if (status !== 200 || !data.activity) {
      formStatus.textContent = t(saveErrorKey(status), language);
      return;
    }
    doneKey = publish ? 'published' : editing ? 'saved' : 'drafted';
    render(language);
    globalThis.scrollTo({ top: 0 });
    document.querySelector('[data-nv-done]').focus();
  } catch {
    formStatus.textContent = t('org.saveFailed', language);
  } finally {
    sending = false;
  }
});

// ---------- Pradžia ----------

/** Redaguojant: pasiima veiklą iš serverio. Redaguoti galima tik juodraštį ar dar neįvykusią veiklą. */
async function loadEditing() {
  note = 'nv.loading';
  render(lang());
  const result = await fetchOrgActivities();
  const item = result?.activities.find((a) => a.id === editId);
  if (!item || item.cancelled || item.status === 'past') {
    note = result === null ? 'org.loadFailed' : 'nv.notFound';
  } else {
    note = null;
    editing = item;
    fillForm(item);
  }
  render(lang());
}

// Vieta žemėlapyje. Pasirinkus rajoną, žemėlapis nuskrenda į jį, o įrašius adresą – taškas atsiranda ten.
const place = setupPlacePicker(form.querySelector('[data-place]'), lang);
// Adreso ieškome, kai organizacija nustoja rašyti (po trumpos pauzės) arba palieka lauką.
// Ne po kiekvienos raidės: OpenStreetMap paieška leidžia tik 1 užklausą per sekundę.
const ADDRESS_PAUSE_MS = 900;
let addressTimer = null;
function searchAddressNow() {
  clearTimeout(addressTimer);
  place.findAddress(form.elements.address.value);
}
form.elements.address.addEventListener('input', () => {
  clearTimeout(addressTimer);
  addressTimer = setTimeout(searchAddressNow, ADDRESS_PAUSE_MS);
});
form.elements.address.addEventListener('change', searchAddressNow);
form.elements.district.addEventListener('change', () =>
  place.showDistrict(form.elements.district.value),
);

setupPage({ page: 'nauja', render });
getCurrentUser().then((user) => {
  account = {
    name: user?.organizationName ?? '',
    approved: user?.organizationApproved === true,
    // Administratorius gali atidaryti organizacijos erdvę, bet veiklų kelti negali (tik organizacija).
    isAdmin: user?.role === 'admin',
  };
  render(lang());
});
if (editId) loadEditing();
