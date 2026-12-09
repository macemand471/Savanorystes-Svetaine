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

const hoursText = (n, language) =>
  `${n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT')} ${t('teachers.hoursShort', language)}`;

/**
 * Piešia veiklų sąrašą į <ul>. Jei veiklų nėra – tuščia būsena su mygtuku „Sukurti veiklą“,
 * kuris atidaro langą (onCreate). Grąžina veiklų skaičių.
 */
export function renderActivityList(list, { classes, language, onCreate }) {
  const items = loadActivities().sort((a, b) => {
    const pastA = activityStatus(a.date) === 'past';
    const pastB = activityStatus(b.date) === 'past';
    return pastA - pastB || a.date.localeCompare(b.date);
  });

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
      const status = activityStatus(item.date);
      const names = item.classIds
        .map((id) => classes.find((c) => c.id === id)?.name)
        .filter(Boolean)
        .join(', ');
      const row = el('li', 'g-row');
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
        `p-badge p-badge-${status === 'past' ? 'done' : 'progress'}`,
        t(`tch.status.${status}`, language),
      );
      row.append(main, spots, badge);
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

/**
 * Paruošia langą „Nauja mokyklos veikla“ (<dialog id="nauja-veikla">).
 * getClasses() – dabartinės klasės, onCreated(activity) – kas daroma sukūrus.
 * Grąžina funkciją, kuri atidaro langą.
 */
export function setupActivityDialog({ getClasses, getLanguage, onCreated }) {
  const dialog = document.getElementById('nauja-veikla');
  const form = dialog.querySelector('[data-new-activity]');
  const checks = form.querySelector('[data-class-checks]');
  setupDialog(dialog);
  form.elements.date.min = todayIso();

  const open = () => {
    renderClassChecks(checks, getClasses());
    openDialog(dialog);
  };
  // Mygtukai su data-open="nauja-veikla" pirmiausia atnaujina klasių sąrašą.
  document.querySelectorAll('[data-open="nauja-veikla"]').forEach((button) => {
    button.addEventListener('click', () => renderClassChecks(checks, getClasses()));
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
    const activity = addActivity(values);
    form.reset();
    dialog.close();
    onCreated(activity);
  });

  return open;
}
