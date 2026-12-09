// Mokytojo sukurtos mokyklos veiklos: sąrašas, tuščia būsena ir langas „Nauja mokyklos veikla“.
// Naudojama dviejuose mokytojo erdvės puslapiuose: /mokytojas (klasės) ir /mokytojas/veiklos.
// Kol veiklų nesaugome duomenų bazėje, jos laikomos šioje naršyklėje (localStorage),
// kad sukurta veikla neišnyktų perėjus į kitą puslapį.
import { t } from './i18n.js';
import { el, openDialog, setupDialog, showFormErrors, todayIso } from './layout.js';
import { formatDate } from './filter.js';
import { parseNumber, validateSchoolActivity } from './validate.js';

const STORAGE_KEY = 'voluntis.teacherActivities';

/** Išsaugotos veiklos arba tuščias sąrašas (jei nieko nėra ar įrašas sugadintas). */
export function loadActivities(storage = globalThis.localStorage) {
  try {
    const list = JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function saveActivities(list, storage = globalThis.localStorage) {
  storage?.setItem(STORAGE_KEY, JSON.stringify(list));
}

/** Veiklos būsena pagal datą: 'past' (įvyko) arba 'upcoming' (artėja). */
export function activityStatus(date, today = todayIso()) {
  return date < today ? 'past' : 'upcoming';
}

/** Būsena sąrašui: atšaukta veikla visada 'cancelled', kitaip – pagal datą. */
export function listStatus(activity, today = todayIso()) {
  return activity.cancelled ? 'cancelled' : activityStatus(activity.date, today);
}

/** Iš formos reikšmių sukuria naują veiklą ir ją išsaugo. Grąžina sukurtą veiklą. */
export function addActivity(values, storage = globalThis.localStorage) {
  const list = loadActivities(storage);
  const activity = {
    id: Math.max(0, ...list.map((a) => a.id)) + 1,
    title: values.title.trim(),
    date: values.date,
    hours: parseNumber(values.hours),
    spots: Number(values.spots),
    registered: 0,
    classIds: values.classIds,
  };
  list.push(activity);
  saveActivities(list, storage);
  return activity;
}

/** Pakeičia esamos veiklos laukus (pavadinimą, datą, valandas, vietas, klases). Grąžina veiklą. */
export function updateActivity(id, values, storage = globalThis.localStorage) {
  const list = loadActivities(storage);
  const activity = list.find((a) => a.id === id);
  if (!activity) return null;
  Object.assign(activity, {
    title: values.title.trim(),
    date: values.date,
    hours: parseNumber(values.hours),
    spots: Number(values.spots),
    classIds: values.classIds,
  });
  saveActivities(list, storage);
  return activity;
}

/**
 * Atšaukia veiklą (cancelled = true) arba ją atkuria (false). Atšauktos veiklos neištriname,
 * kad mokytojas matytų, kas atšaukta, ir galėtų atkurti, jei paspaudė per klaidą.
 */
export function setActivityCancelled(id, cancelled, storage = globalThis.localStorage) {
  const list = loadActivities(storage);
  const activity = list.find((a) => a.id === id);
  if (!activity) return null;
  activity.cancelled = cancelled;
  saveActivities(list, storage);
  return activity;
}

// Žymos spalva pagal būseną (klasės iš pages.css).
const STATUS_BADGE = { upcoming: 'progress', past: 'done', cancelled: 'rejected' };

const hoursText = (n, language) =>
  `${n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT')} ${t('teachers.hoursShort', language)}`;

/** Mažas mygtukas veiklos eilutėje (pvz. „Redaguoti“). Ekrano skaitytuvui – su veiklos pavadinimu. */
function rowButton(className, label, title, onClick) {
  const button = el('button', className, label);
  button.type = 'button';
  button.setAttribute('aria-label', `${label}: ${title}`);
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Mygtukai po artėjančia veikla: „Redaguoti“ ir „Atšaukti veiklą“.
 * Atšaukiant pirmiausia paklausiama „Ar tikrai?“ toje pačioje eilutėje (be naršyklės lango).
 * Atšauktai veiklai – „Atkurti“. Įvykusiai – nieko.
 */
function rowActions(item, status, language, { onEdit, onChange }) {
  const actions = el('div', 'g-row-actions');
  const title = item.title;
  if (status === 'cancelled') {
    actions.append(
      rowButton('g-link', t('tch.restore', language), title, () => {
        setActivityCancelled(item.id, false);
        onChange(item, 'restored');
      }),
    );
  } else if (status === 'upcoming') {
    const askCancel = () => {
      const yes = rowButton(
        'h-btn h-btn-small g-danger',
        t('tch.cancelYes', language),
        title,
        () => {
          setActivityCancelled(item.id, true);
          onChange(item, 'cancelled');
        },
      );
      const no = rowButton('h-btn h-btn-line h-btn-small', t('tch.cancelNo', language), title, () =>
        onChange(item, 'kept'),
      );
      actions.replaceChildren(el('p', 'g-row-ask', t('tch.cancelAsk', language)), yes, no);
      no.focus();
    };
    actions.append(
      rowButton('h-btn h-btn-line h-btn-small', t('tch.edit', language), title, () => onEdit(item)),
      rowButton('g-link', t('tch.cancel', language), title, askCancel),
    );
  }
  return actions;
}

/**
 * Piešia veiklų sąrašą į <ul>. Jei veiklų nėra – tuščia būsena su mygtuku „Sukurti veiklą“,
 * kuris atidaro langą (onCreate). onEdit(veikla) atidaro redagavimą, onChange(veikla, kas) –
 * po atšaukimo ar atkūrimo. Grąžina veiklų skaičių.
 */
export function renderActivityList(list, { classes, language, onCreate, onEdit, onChange }) {
  // Artėjančios viršuje, po jų įvykusios, atšauktos – pačioje apačioje.
  const order = { upcoming: 0, past: 1, cancelled: 2 };
  const items = loadActivities().sort(
    (a, b) => order[listStatus(a)] - order[listStatus(b)] || a.date.localeCompare(b.date),
  );

  if (items.length === 0) {
    const empty = el('li', 'm-empty');
    const button = el('button', 'h-btn h-btn-yellow', t('tch.createActivity', language));
    button.type = 'button';
    button.addEventListener('click', onCreate);
    empty.append(
      el('p', 'm-empty-title', t('tch.empty', language)),
      el('p', 'p-small', t('tch.emptyText', language)),
      button,
    );
    list.replaceChildren(empty);
    return 0;
  }

  list.replaceChildren(
    ...items.map((item) => {
      const status = listStatus(item);
      const names = item.classIds
        .map((id) => classes.find((c) => c.id === id)?.name)
        .filter(Boolean)
        .join(', ');
      const row = el('li', `g-row is-${status}`);
      const main = el('div', 'g-row-main');
      main.append(
        el('p', 'g-row-title', item.title),
        el(
          'p',
          'p-small m-row-meta',
          `${formatDate(item.date, language)} · ${hoursText(item.hours, language)} · ${t('tch.forClasses', language)}: ${names}`,
        ),
      );
      const spots = el(
        'p',
        'g-row-spots',
        t('tch.registered', language)
          .replace('{n}', String(item.registered))
          .replace('{m}', String(item.spots)),
      );
      const badge = el(
        'span',
        `p-badge p-badge-${STATUS_BADGE[status]}`,
        t(`tch.status.${status}`, language),
      );
      row.append(main, spots, badge, rowActions(item, status, language, { onEdit, onChange }));
      return row;
    }),
  );
  return items.length;
}

/** Klasių varnelės lange. Jau pažymėtos lieka pažymėtos, kai sąrašas piešiamas iš naujo. */
function renderClassChecks(box, classes) {
  const checked = new Set(
    [...box.querySelectorAll('input:checked')].map((input) => Number(input.value)),
  );
  box.replaceChildren(
    ...classes.map((klass) => {
      const label = el('label', 'm-check');
      const input = el('input');
      input.type = 'checkbox';
      input.name = 'classIds';
      input.value = String(klass.id);
      input.checked = checked.has(klass.id);
      label.append(input, el('span', '', klass.name));
      return label;
    }),
  );
}

/** Rodo arba išvalo klaidą prie klasių varnelių (jų kelios, todėl ne per showFormErrors). */
function showClassError(form, errors, language) {
  const fieldset = form.querySelector('.m-checks');
  form.querySelector('[data-error="classIds"]').textContent = errors.classIds
    ? t(errors.classIds, language)
    : '';
  fieldset.setAttribute('aria-invalid', String(Boolean(errors.classIds)));
}

/** Lango antraštė ir mygtukas: „Nauja mokyklos veikla“ / „Sukurti“ arba „Redaguoti veiklą“ / „Išsaugoti“. */
function setDialogMode(dialog, editing, language) {
  const heading = dialog.querySelector('h2');
  const submit = dialog.querySelector('button[type=submit]');
  // data-i18n keičiame taip pat, kad perjungus kalbą tekstas liktų teisingas.
  heading.dataset.i18n = editing ? 'tch.editActivityTitle' : 'tch.activityDialogTitle';
  submit.dataset.i18n = editing ? 'tch.saveActivity' : 'tch.createButton';
  heading.textContent = t(heading.dataset.i18n, language);
  submit.textContent = t(submit.dataset.i18n, language);
  dialog.querySelector('[data-dialog-intro]').hidden = editing;
}

/**
 * Paruošia langą „Nauja mokyklos veikla“ (<dialog id="nauja-veikla">). Tas pats langas
 * naudojamas ir redaguoti. getClasses() – dabartinės klasės, onCreated(activity) – kas daroma
 * sukūrus, onEdited(activity) – kas daroma išsaugojus pakeitimus.
 * Grąžina { open, edit }: open() – nauja veikla, edit(veikla) – redaguoti esamą.
 */
export function setupActivityDialog({ getClasses, getLanguage, onCreated, onEdited }) {
  const dialog = document.getElementById('nauja-veikla');
  const form = dialog.querySelector('[data-new-activity]');
  const checks = form.querySelector('[data-class-checks]');
  setupDialog(dialog);
  form.elements.date.min = todayIso();
  let editingId = null; // null – kuriama nauja veikla

  const startNew = () => {
    editingId = null;
    form.reset();
    setDialogMode(dialog, false, getLanguage());
    renderClassChecks(checks, getClasses());
  };
  const open = () => {
    startNew();
    openDialog(dialog);
  };
  const edit = (activity) => {
    const language = getLanguage();
    editingId = activity.id;
    setDialogMode(dialog, true, language);
    form.elements.title.value = activity.title;
    form.elements.date.value = activity.date;
    form.elements.hours.value = activity.hours.toLocaleString(
      language === 'en' ? 'en-GB' : 'lt-LT',
    );
    form.elements.spots.value = String(activity.spots);
    renderClassChecks(checks, getClasses());
    for (const input of checks.querySelectorAll('input')) {
      input.checked = activity.classIds.includes(Number(input.value));
    }
    openDialog(dialog);
  };
  // Mygtukai su data-open="nauja-veikla" atidaro tuščią langą naujai veiklai.
  document.querySelectorAll('[data-open="nauja-veikla"]').forEach((button) => {
    button.addEventListener('click', startNew);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const language = getLanguage();
    const data = new FormData(form);
    const values = { ...Object.fromEntries(data), classIds: data.getAll('classIds').map(Number) };
    const errors = validateSchoolActivity(values, todayIso());
    const first = showFormErrors(form, ['title', 'date', 'hours', 'spots'], errors, language);
    showClassError(form, errors, language);
    if (first) {
      form.elements[first].focus();
      return;
    }
    if (errors.classIds) {
      checks.querySelector('input')?.focus();
      return;
    }
    const wasEditing = editingId !== null;
    const activity = wasEditing ? updateActivity(editingId, values) : addActivity(values);
    editingId = null;
    form.reset();
    dialog.close();
    if (wasEditing) onEdited?.(activity);
    else onCreated(activity);
  });

  return { open, edit };
}
