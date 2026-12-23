// Mokytojo sukurtos mokyklos veiklos: sąrašas, tuščia būsena ir langas „Nauja mokyklos veikla“.
// Naudojama dviejuose mokytojo erdvės puslapiuose: /mokytojas (klasės) ir /mokytojas/veiklos.
// Veiklos saugomos duomenų bazėje (migracija 011): /api/mokytojas/mokyklos-veiklos.php (sąrašas)
// ir /api/mokytojas/mokyklos-veikla.php (kurti, keisti, atšaukti). Teises tikrina serveris.
import { t } from './i18n.js';
import { el, openDialog, setupDialog, showFormErrors, todayIso } from './layout.js';
import { formatDate } from './filter.js';
import { validateSchoolActivity } from './validate.js';
import { postJson } from './auth.js';

/**
 * Mokytojo veiklos iš serverio. Grąžina { ready: true, activities, classes } arba { ready: false, error },
 * kai migracija 011 dar nepaleista ('tch.needsMigration') ar serveris nepasiekiamas.
 * classes – klasės, kurioms galima skirti veiklą: savos ir kitų tos pačios mokyklos mokytojų
 * ([{ id, name, initials }], initials – klasės mokytojo inicialai, pvz. „J M“). Senesnis serveris jų nesiunčia – tada null.
 * canSchoolWide: true – mokykla ar jos mokytojas gali skirti veiklą visai mokyklai (rodome jungiklį).
 */
export async function fetchSchoolActivities(fetcher = globalThis.fetch) {
  try {
    const response = await fetcher('/api/mokytojas/mokyklos-veiklos.php', {
      credentials: 'same-origin',
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && Array.isArray(data.activities)) {
      const classes = Array.isArray(data.classes) ? data.classes : null;
      // Mokyklai serveris atsiunčia ir jos mokytojų veiklas (tik peržiūrai).
      const teacherActivities = Array.isArray(data.teacherActivities) ? data.teacherActivities : [];
      return {
        ready: true,
        activities: data.activities,
        teacherActivities,
        ...(classes && { classes }),
        ...(data.canSchoolWide === true && { canSchoolWide: true }),
      };
    }
    return {
      ready: false,
      error: data.error === 'tch.needsMigration' ? data.error : 'tch.loadFailed',
    };
  } catch {
    return { ready: false, error: 'tch.loadFailed' };
  }
}

/** Serverio atsakymas -> { activity } arba { errors } (prie laukų) arba { error } (bendra klaida). */
function saveResult(data) {
  if (data.ok && data.activity) return { activity: data.activity };
  if (data.errors) return { errors: data.errors };
  // Žinomos klaidos rodomos savo tekstu: dar nepaleista migracija arba mokyklos dar nepatvirtino komanda.
  const known = ['tch.needsMigration', 'sch.notApproved', 'tch.notApproved'];
  return { error: known.includes(data.error) ? data.error : 'tch.saveFailed' };
}

/** Sukuria naują veiklą (id = null) arba pakeičia esamą. Grąžina kaip saveResult. */
export async function saveSchoolActivity(values, id = null, post = postJson) {
  const body = {
    action: id === null ? 'create' : 'update',
    ...(id === null ? {} : { id }),
    title: values.title.trim(),
    date: values.date,
    time: values.time,
    hours: String(values.hours),
    spots: Number(values.spots),
    classIds: values.classIds,
    ...(values.schoolWide && { schoolWide: true }),
  };
  try {
    const { data } = await post('/api/mokytojas/mokyklos-veikla.php', body);
    return saveResult(data);
  } catch {
    return { error: 'tch.saveFailed' };
  }
}

/**
 * Atšaukia veiklą (cancelled = true) arba ją atkuria (false). Atšauktos veiklos neištriname,
 * kad mokytojas matytų, kas atšaukta, ir galėtų atkurti, jei paspaudė per klaidą.
 */
export async function setSchoolActivityCancelled(id, cancelled, post = postJson) {
  try {
    const { data } = await post('/api/mokytojas/mokyklos-veikla.php', {
      action: cancelled ? 'cancel' : 'restore',
      id,
    });
    return saveResult(data);
  } catch {
    return { error: 'tch.saveFailed' };
  }
}

/** Veiklos būsena pagal datą: 'past' (įvyko) arba 'upcoming' (artėja). */
export function activityStatus(date, today = todayIso()) {
  return date < today ? 'past' : 'upcoming';
}

/** Būsena sąrašui: atšaukta veikla visada 'cancelled', kitaip – pagal datą. */
export function listStatus(activity, today = todayIso()) {
  return activity.cancelled ? 'cancelled' : activityStatus(activity.date, today);
}

/** Artėjančios viršuje, po jų įvykusios, atšauktos – pačioje apačioje. */
export function sortActivities(items, today = todayIso()) {
  const order = { upcoming: 0, past: 1, cancelled: 2 };
  return [...items].sort(
    (a, b) =>
      order[listStatus(a, today)] - order[listStatus(b, today)] ||
      `${a.date}${a.time ?? ''}`.localeCompare(`${b.date}${b.time ?? ''}`),
  );
}

// Žymos spalva pagal būseną (klasės iš pages.css).
const STATUS_BADGE = { upcoming: 'progress', past: 'done', cancelled: 'rejected' };

const hoursText = (n, language) =>
  `${n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT')} ${t('teachers.hoursShort', language)}`;

/** Data ir pradžios laikas, pvz. „sausio 20 d., 14:30“. Senos veiklos be laiko – tik data. */
export function whenText(item, language) {
  const date = formatDate(item.date, language);
  return item.time ? `${date}, ${item.time}` : date;
}

/** Kas mato veiklą: „Visa mokykla“ arba „Klasės: 8a, 8b“. */
export function audienceText(item, classes, language) {
  if (item.schoolWide) return t('sch.wholeSchool', language);
  const names = item.classIds
    .map((id) => classes.find((c) => c.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  return `${t('tch.forClasses', language)}: ${names}`;
}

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
      rowButton('g-link', t('tch.restore', language), title, async () => {
        const result = await setSchoolActivityCancelled(item.id, false);
        onChange(result.activity ?? item, result.error ?? 'restored');
      }),
    );
  } else if (status === 'upcoming') {
    const askCancel = () => {
      const yes = rowButton(
        'h-btn h-btn-small g-danger',
        t('tch.cancelYes', language),
        title,
        async () => {
          yes.disabled = true;
          const result = await setSchoolActivityCancelled(item.id, true);
          onChange(result.activity ?? item, result.error ?? 'cancelled');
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
 * Piešia veiklų sąrašą (activities) į <ul>. Jei veiklų nėra – tuščia būsena su mygtuku
 * „Sukurti veiklą“, kuris atidaro langą (onCreate). onEdit(veikla) atidaro redagavimą,
 * onChange(veikla, kas) – po atšaukimo ar atkūrimo (kas – 'cancelled', 'restored', 'kept'
 * arba klaidos i18n raktas). Grąžina veiklų skaičių.
 * readOnly – sąrašas tik peržiūrai (mokykla mato savo mokytojų veiklas): be mygtukų ir tuščios būsenos,
 * o prie kiekvienos veiklos parašyta, kuris mokytojas ją sukūrė (item.teacher).
 */
export function renderActivityList(
  list,
  { activities, classes, language, onCreate, onEdit, onChange, readOnly = false },
) {
  const items = sortActivities(activities);

  if (items.length === 0 && readOnly) {
    list.replaceChildren();
    return 0;
  }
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
      const row = el('li', `g-row g-row-plain is-${status}`);
      const main = el('div', 'g-row-main');
      main.append(
        el('p', 'g-row-title', item.title),
        el(
          'p',
          'p-small m-row-meta',
          `${whenText(item, language)} · ${hoursText(item.hours, language)} · ${audienceText(item, classes, language)}`,
        ),
      );
      if (item.teacher) {
        main.append(
          el('p', 'p-small m-row-meta', `${t('sch.createdBy', language)}: ${item.teacher}`),
        );
      }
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
      row.append(main, spots, badge);
      if (!readOnly) row.append(rowActions(item, status, language, { onEdit, onChange }));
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
      // Mokytojo inicialai mažai kampe, kad dvi „11d“ būtų galima atskirti.
      if (klass.initials) label.append(el('span', 'm-check-initials', klass.initials));
      return label;
    }),
  );
}

/**
 * Mygtukas „Visoms klasėms“: vienu paspaudimu pažymi visas klases, o kai visos pažymėtos –
 * „Nuimti visas“. Kai klasė tik viena, mygtuko nerodome.
 */
function setupCheckAll(checks, getLanguage) {
  const button = el('button', 'h-btn h-btn-line h-btn-small m-check-all');
  button.type = 'button';
  checks.before(button);
  const inputs = () => [...checks.querySelectorAll('input')];
  const update = () => {
    const all = inputs();
    const allChecked = all.length > 0 && all.every((input) => input.checked);
    button.hidden = all.length < 2;
    button.textContent = t(allChecked ? 'tch.uncheckAll' : 'tch.checkAll', getLanguage());
  };
  button.addEventListener('click', () => {
    const all = inputs();
    const check = !all.every((input) => input.checked);
    for (const input of all) input.checked = check;
    update();
  });
  checks.addEventListener('change', update);
  return update;
}

/**
 * Jungiklis „Tik mūsų mokyklos mokiniams“ (name="schoolWide"). Įjungus veiklą mato visa
 * mokykla, todėl klasių varneles paslepiame. Grąžina funkciją set(leidžiama, įjungta). Išjungtas (disabled)
 * laukas į formos duomenis nepatenka: mokytojas be patvirtintos mokyklos tik žymi klases.
 */
function setupSchoolWide(form) {
  const input = form.elements.schoolWide;
  const update = () => {
    form.querySelector('.m-checks').hidden = !input.disabled && input.checked;
  };
  input.addEventListener('change', update);
  return (allowed, checked) => {
    input.disabled = !allowed;
    input.checked = checked;
    input.closest('[data-school-wide]').hidden = !allowed;
    update();
  };
}

/** Rodo arba išvalo klaidą prie klasių varnelių (jų kelios, todėl ne per showFormErrors). */
function showClassError(form, errors, language) {
  const fieldset = form.querySelector('.m-checks');
  form.querySelector('[data-error="classIds"]').textContent = errors.classIds
    ? t(errors.classIds, language)
    : '';
  fieldset.setAttribute('aria-invalid', String(Boolean(errors.classIds)));
}

/** Parodo klaidas prie laukų ir perkelia fokusą į pirmą klaidingą. Grąžina, ar buvo klaidų. */
function showErrors(form, checks, errors, language) {
  const first = showFormErrors(form, ['title', 'date', 'time', 'hours', 'spots'], errors, language);
  showClassError(form, errors, language);
  if (first) {
    form.elements[first].focus();
    return true;
  }
  if (errors.classIds) {
    checks.querySelector('input')?.focus();
    return true;
  }
  return false;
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
 * getCanSchoolWide() – ar rodyti jungiklį „visai mokyklai“ (atsako serveris).
 * Grąžina { open, edit }: open() – nauja veikla, edit(veikla) – redaguoti esamą.
 */
export function setupActivityDialog({
  getClasses,
  getLanguage,
  getCanSchoolWide = () => false,
  onCreated,
  onEdited,
}) {
  const dialog = document.getElementById('nauja-veikla');
  const form = dialog.querySelector('[data-new-activity]');
  const checks = form.querySelector('[data-class-checks]');
  setupDialog(dialog);
  const updateCheckAll = setupCheckAll(checks, getLanguage);
  const setSchoolWide = setupSchoolWide(form);
  form.elements.date.min = todayIso();
  let editingId = null; // null – kuriama nauja veikla

  const startNew = () => {
    editingId = null;
    form.reset();
    formError.textContent = '';
    setDialogMode(dialog, false, getLanguage());
    renderClassChecks(checks, getClasses());
    updateCheckAll();
    setSchoolWide(getCanSchoolWide(), true); // nauja veikla – iš pradžių visai mokyklai
  };
  const open = () => {
    startNew();
    openDialog(dialog);
  };
  const edit = (activity) => {
    const language = getLanguage();
    editingId = activity.id;
    formError.textContent = '';
    setDialogMode(dialog, true, language);
    form.elements.title.value = activity.title;
    form.elements.date.value = activity.date;
    form.elements.time.value = activity.time ?? ''; // senos veiklos gali būti be laiko
    form.elements.hours.value = activity.hours.toLocaleString(
      language === 'en' ? 'en-GB' : 'lt-LT',
    );
    form.elements.spots.value = String(activity.spots);
    renderClassChecks(checks, getClasses());
    for (const input of checks.querySelectorAll('input')) {
      input.checked = activity.classIds.includes(Number(input.value));
    }
    updateCheckAll();
    setSchoolWide(getCanSchoolWide(), activity.schoolWide === true);
    openDialog(dialog);
  };
  // Mygtukai su data-open="nauja-veikla" atidaro tuščią langą naujai veiklai.
  document.querySelectorAll('[data-open="nauja-veikla"]').forEach((button) => {
    button.addEventListener('click', startNew);
  });

  // Bendra klaida (pvz. „Nepavyko išsaugoti“) – virš mygtuko „Sukurti“.
  const submit = form.querySelector('button[type=submit]');
  const formError = el('p', 'h-error');
  formError.setAttribute('role', 'alert');
  submit.before(formError);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return; // dvigubas paspaudimas
    const language = getLanguage();
    formError.textContent = '';
    const data = new FormData(form);
    const schoolWide = data.has('schoolWide');
    const values = {
      ...Object.fromEntries(data),
      schoolWide,
      classIds: schoolWide ? [] : data.getAll('classIds').map(Number),
    };
    const errors = validateSchoolActivity(values, todayIso());
    if (showErrors(form, checks, errors, language)) return;

    const wasEditing = editingId !== null;
    submit.disabled = true;
    const result = await saveSchoolActivity(values, editingId);
    submit.disabled = false;
    if (result.errors) {
      // Įjungus jungiklį klasių varnelės paslėptos, todėl jų klaidą rodome virš mygtuko.
      if (schoolWide && result.errors.classIds)
        formError.textContent = t(result.errors.classIds, language);
      showErrors(form, checks, result.errors, language);
      return;
    }
    if (result.error) {
      formError.textContent = t(result.error, language);
      return;
    }
    editingId = null;
    form.reset();
    dialog.close();
    if (wasEditing) onEdited?.(result.activity);
    else onCreated(result.activity);
  });

  return { open, edit };
}

/**
 * Ar rodyti „dar tikriname“ pranešimą: mokyklai, kurios dar nepatvirtino komanda, ir mokytojui,
 * kurio dar nepatvirtino nei mokykla, nei komanda (serveris praneša teacherApproved: false).
 * Administratoriui – ne.
 */
export function schoolWaitsApproval(user) {
  if (user?.role === 'teacher') return user.teacherApproved === false;
  return user?.role === 'school' && user.schoolApproved !== true;
}

/**
 * Nepatvirtintai mokyklai ar mokytojui parodo pranešimą ([data-not-approved]) ir išjungia mygtukus „Nauja klasė“
 * bei „Sukurti mokyklos veiklą“. Tai tik sąsaja: serveris vis tiek neleidžia (require_class_owner).
 */
export function showSchoolApproval(user) {
  const waiting = schoolWaitsApproval(user);
  for (const node of document.querySelectorAll('[data-not-approved]')) node.hidden = !waiting;
  if (!waiting) return;
  for (const button of document.querySelectorAll(
    '[data-open="nauja-veikla"], [data-open="nauja-klase"]',
  )) {
    button.disabled = true;
  }
}
