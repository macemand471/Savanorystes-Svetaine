// Administratoriaus skydelis (admin/index.html): organizacijų ir mokyklų patvirtinimas,
// vartotojai, klausimai, būsena (cron, laiškų eilė, klaidos) ir nuorodos į visas kitas erdves.
// Puslapį mato tik rolė „admin“ (guardArea faile layout.js), o duomenis serveris duoda
// tik administratoriui (public/api/admin/, require_role('admin')).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organization.css';
import '../styles/admin.css';
import { postJson } from './auth.js';
import { t } from './i18n.js';
import { el, setupPage } from './layout.js';
import { formatDate } from './filter.js';
import { searchText } from './searchText.js';

/** Migracijos, kurios turi būti paleistos serveryje (database/migrations/). Pridėjus naują – įrašyti čia. */
export const EXPECTED_MIGRATIONS = [
  '001_paskyros',
  '002_mokyklos_ir_mokytojai',
  '003_klausimai',
  '004_slaptazodzio_atkurimas',
  '005_atmetimai',
  '006_veiklos',
  '007_valandos',
  '008_mokiniai',
  '009_gimimo_metai',
  '010_klases',
  '011_mokyklos_veiklos',
  '012_klases_prasymai',
  '013_veiklu_vieta',
  '014_klasiu_skelbimai',
  '015_mokytoju_mokyklos',
  '016_saugumas',
  '017_laiskai',
  '018_saugojimas',
  '019_busena',
  '020_mokyklos_veiklu_laikas',
  '021_pasto_patvirtinimas',
  '022_veikla_visai_mokyklai',
  '023_tvirtinimo_taisykles',
  '024_veiklu_pranesimai',
];

/** Atmetimo priežasties ilgis (toks pat kaip serveryje, public/api/admin/atmesti.php). */
export const REASON_MIN = 5;
export const REASON_MAX = 500;

export const ROLES = ['student', 'teacher', 'organization', 'school', 'admin'];

/** Erdvės, kurias administratorius gali atidaryti. */
const AREA_LINKS = [
  { href: '/mokinys', key: 'adm.area.student' },
  { href: '/mokytojas', key: 'adm.area.teacher' },
  { href: '/mokykla', key: 'adm.area.school' },
  { href: '/organizacija', key: 'adm.area.organization' },
  { href: '/', key: 'adm.area.public' },
  { href: '/registracija', key: 'adm.area.register' },
];

/**
 * Vartotojų paieška: `query` ieškomas varde ir el. pašte (tinka ir be lietuviškų raidžių),
 * `role` – tik ta rolė ('' – visos).
 */
export function filterUsers(users, query = '', role = '') {
  const needle = searchText(query);
  return users.filter((user) => {
    if (role && user.role !== role) return false;
    if (!needle) return true;
    return searchText(`${user.name} ${user.email}`).includes(needle);
  });
}

/**
 * Po trynimo pašalina vartotoją iš skydelio duomenų: iš sąrašo, rolių skaičiaus
 * ir iš organizacijų ar mokyklų (jos ištrinamos kartu su paskyra).
 */
export function withoutUser(overview, user) {
  const others = (list) => list.filter((item) => item.email !== user.email);
  return {
    ...overview,
    users: overview.users.filter((item) => item.id !== user.id),
    roles: { ...overview.roles, [user.role]: Math.max(0, (overview.roles[user.role] ?? 0) - 1) },
    organizations: others(overview.organizations),
    schools: others(overview.schools),
    teachers: overview.teachers ? others(overview.teachers) : overview.teachers,
  };
}

/**
 * Po atmestos organizacijos ar mokyklos trynimo pašalina ją iš skydelio duomenų
 * kartu su jos paskyra (vartotojų sąrašas ir rolių skaičius).
 */
export function withoutPlace(overview, type, place) {
  const listName = type === 'school' ? 'schools' : 'organizations';
  const user = overview.users.find((item) => item.email === place.email) ?? {
    id: null,
    email: place.email,
    role: type,
  };
  const after = withoutUser(overview, user);
  return { ...after, [listName]: after[listName].filter((item) => item.id !== place.id) };
}

/** Po klausimo trynimo pašalina jį iš skydelio duomenų. */
export function withoutQuestion(overview, question) {
  return { ...overview, questions: overview.questions.filter((item) => item.id !== question.id) };
}

/**
 * Kuri skydelio dalis dabar matoma (pagal ją paryškinamas meniu punktas).
 * `sections` – [{ key, top }], kur `top` – dalies viršaus atstumas nuo lango viršaus.
 * Aktyvi paskutinė dalis, kurios viršus jau pakilo iki `offset` (po viršaus juosta);
 * jei nė viena – pirmoji (puslapio viršus).
 */
export function pickActiveSection(sections, offset) {
  let active = sections[0]?.key ?? null;
  for (const section of sections) {
    if (section.top <= offset) active = section.key;
  }
  return active;
}

/**
 * Organizacijos, mokyklos ar mokytojo būsena: 'approved' (patvirtinta), 'rejected' (atmesta) arba 'waiting'.
 * Mokytoją gali patvirtinti ir jo mokykla (schoolConfirmed).
 */
export function placeStatus(place) {
  if (place.approvedAt || place.schoolConfirmed) return 'approved';
  if (place.rejectedAt) return 'rejected';
  return 'waiting';
}

/** Atmetimo priežasties klaida (i18n raktas) arba null, jei priežastis tinka. */
export function rejectionReasonError(reason) {
  const length = reason.trim().length;
  return length < REASON_MIN || length > REASON_MAX ? 'adm.rejectReasonError' : null;
}

/** Kurių migracijų dar nėra serveryje (pagal EXPECTED_MIGRATIONS). */
export function missingMigrations(applied, expected = EXPECTED_MIGRATIONS) {
  return expected.filter((name) => !applied.includes(name));
}

/** Viršaus skaičiai: visi vartotojai, laukiančios patvirtinimo vietos ir neatsakyti klausimai. */
export function adminSummary(data) {
  const waiting = (list) => list.filter((item) => placeStatus(item) === 'waiting').length;
  return {
    users: Object.values(data.roles).reduce((total, n) => total + n, 0),
    waiting: waiting(data.organizations) + waiting(data.schools) + waiting(data.teachers ?? []),
    questions: data.questions.filter((q) => !q.answeredAt).length,
  };
}

// ---------- Būsena: cron, laiškų eilė, klaidos ----------

/** Cron paleidžiamas kas valandą. Jei sėkmingo paleidimo nebuvo ilgiau nei tiek minučių – įspėjame. */
export const CRON_LATE_MINUTES = 120;
/** Jei neišsiųstas laiškas laukia ilgiau nei tiek minučių – įspėjame (cron turėjo jį išsiųsti). */
export const MAIL_LATE_MINUTES = 120;

/**
 * Ar cron veikia: 'missing' (migracija 019 nepaleista), 'never' (dar nė karto nepaleistas),
 * 'failed' (paskutinis paleidimas su klaida), 'late' (seniai nebuvo sėkmingo) arba 'ok'.
 * Paskutinis paleidimas, kuris dar nebaigtas (ok: null), laikomas klaida tik jei jis senesnis nei 10 min.
 */
export function cronHealth(cron) {
  if (!cron) return 'missing';
  if (!cron.last) return 'never';
  const stuck = cron.last.ok === null && cron.last.minutesAgo > 10;
  if (cron.last.ok === false || stuck) return 'failed';
  if (cron.lastOkMinutesAgo === null || cron.lastOkMinutesAgo > CRON_LATE_MINUTES) return 'late';
  return 'ok';
}

/** Laiškų eilė: 'missing' (migracija 017), 'failed' (yra neišsiųstų visai), 'late' (laukia per ilgai) arba 'ok'. */
export function mailHealth(mail) {
  if (!mail) return 'missing';
  if (mail.failed > 0) return 'failed';
  if (mail.oldestMinutes !== null && mail.oldestMinutes > MAIL_LATE_MINUTES) return 'late';
  return 'ok';
}

/** Klaidos: 'missing' (migracija 019), 'failed' (buvo per paskutinę parą), 'ok'. */
export function errorsHealth(errors) {
  if (!errors) return 'missing';
  return errors.day > 0 ? 'failed' : 'ok';
}

/** „Prieš kiek laiko“ tekstas: ką tik, prieš 5 min., prieš 3 val., prieš 2 d. */
export function agoText(minutes, language) {
  if (minutes < 1) return t('adm.agoNow', language);
  if (minutes < 60) return t('adm.agoMinutes', language).replace('{n}', minutes);
  if (minutes < 60 * 24)
    return t('adm.agoHours', language).replace('{n}', Math.floor(minutes / 60));
  return t('adm.agoDays', language).replace('{n}', Math.floor(minutes / (60 * 24)));
}

let data = null; // serverio atsakymas (/api/admin/apzvalga.php)
let refreshActiveSection = () => {}; // perskaičiuoja aktyvų meniu punktą (žr. setupSectionNav)
let confirmDeleteId = null; // kurio vartotojo trynimą dabar reikia patvirtinti
let confirmRemoveKey = null; // kurio atmesto įrašo ar klausimo trynimą reikia patvirtinti, pvz., 'question:3'
let rejectKey = null; // kurios organizacijos ar mokyklos atmetimo forma atidaryta, pvz., 'organization:5'
let rejectDraft = '';
let mailNotice = null; // organizacijos pavadinimas, jei atmetimo laiško išsiųsti nepavyko // ką administratorius jau parašė priežasties laukelyje (kad neprarastų perpiešiant)
let loadFailed = false;
let status = null; // „Būsenos“ atsakymas (/api/admin/busena.php)
let statusState = 'loading'; // 'loading' | 'ready' | 'failed'
const lang = () => document.documentElement.lang;

/** Data iš duomenų bazės („2026-12-09 19:22:30“) gražiu formatu. */
function dateText(value, language) {
  return value ? formatDate(value.slice(0, 10), language) : '';
}

async function load() {
  try {
    const response = await fetch('/api/admin/apzvalga.php', { credentials: 'same-origin' });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(String(response.status));
    data = body;
    loadFailed = false;
  } catch {
    loadFailed = true;
  }
  render(lang());
  refreshActiveSection(); // sąrašai užpildyti – dalių vietos pasikeitė
}

/**
 * Siunčia pakeitimą į serverį. Kol laukiame, mygtukas išjungtas (dvigubas paspaudimas nieko nesugadina).
 * Pavykus – atnaujina įrašą ir perpiešia puslapį, nepavykus – parodo klaidą šalia.
 */
async function save(button, errorBox, path, body, apply) {
  if (button.disabled) return;
  button.disabled = true;
  errorBox.textContent = '';
  try {
    const { status, data: result } = await postJson(path, body);
    if (status !== 200 || !result.ok) throw new Error(String(status));
    apply(result);
    render(lang());
  } catch {
    button.disabled = false;
    errorBox.textContent = t('adm.saveError', lang());
  }
}

function renderSummary(language) {
  const status = document.querySelector('[data-load-status]');
  status.textContent = loadFailed
    ? t('adm.loadError', language)
    : data
      ? ''
      : t('adm.loading', language);
  if (!data) return;
  const summary = adminSummary(data);
  for (const [key, value] of Object.entries(summary)) {
    document.querySelector(`[data-stat="${key}"]`).textContent = String(value);
  }
}

function renderAreas(language) {
  const list = document.querySelector('[data-areas]');
  list.replaceChildren(
    ...AREA_LINKS.map((link) => {
      const item = el('li');
      const a = el('a', 'h-btn h-btn-line', t(link.key, language));
      a.href = link.href;
      item.append(a);
      return item;
    }),
  );
}

const STATUS_BADGE = {
  approved: ['p-badge-confirmed', 'adm.approved'],
  rejected: ['p-badge-rejected', 'adm.rejected'],
  waiting: ['p-badge-pending', 'adm.waiting'],
};

/** Mažas mygtukas organizacijos ar mokyklos eilutėje. Ekrano skaitytuvui – kartu su pavadinimu. */
function placeButton(className, key, place, language) {
  const button = el('button', `h-btn h-btn-small ${className}`, t(key, language));
  button.type = 'button';
  button.setAttribute('aria-label', `${button.textContent}: ${place.name}`);
  return button;
}

/**
 * Viena organizacija ar mokykla su būsena ir mygtukais:
 * laukia – „Patvirtinti“ ir „Atmesti“; patvirtinta – „Atšaukti patvirtinimą“ ir „Atmesti“;
 * atmesta – priežastis ir „Patvirtinti“ (jei komanda persigalvojo).
 */
function placeRow(type, place, language) {
  const row = el('li', 'g-row adm-row');
  const main = el('div', 'g-row-main');
  main.append(el('p', 'g-row-title', place.name));
  // Mokytojas neturi įmonės kodo – vietoj jo rodome mokyklą, kurią jis nurodė.
  const meta =
    type === 'teacher'
      ? [t('adm.teacherSchool', language).replace('{school}', place.school)]
      : [
          t('adm.code', language).replace('{code}', place.code),
          t('adm.contact', language).replace('{name}', place.contact),
        ];
  meta.push(t('adm.registered', language).replace('{date}', dateText(place.createdAt, language)));
  main.append(el('p', 'p-small', meta.join(' · ')));
  const mail = el('a', 'adm-mail', place.email);
  mail.href = `mailto:${place.email}`;
  main.append(mail);

  const status = placeStatus(place);
  if (status === 'rejected') {
    // Priežastis – per textContent (el), todėl joje esantis HTML nevykdomas.
    const reason = el('p', 'adm-reason');
    reason.append(
      el('strong', '', `${t('adm.rejectedReason', language)} `),
      document.createTextNode(place.rejectionReason ?? ''),
    );
    main.append(reason);
  }

  const [badgeClass, badgeKey] = STATUS_BADGE[status];
  const badge = el('span', `p-badge ${badgeClass}`, t(badgeKey, language));
  const error = el('p', 'h-error adm-row-error');
  error.setAttribute('role', 'alert');

  const approved = status === 'approved';
  const approve = placeButton(
    approved ? 'h-btn-line' : 'h-btn-green',
    approved ? 'adm.revoke' : 'adm.approve',
    place,
    language,
  );
  approve.addEventListener('click', () =>
    save(
      approve,
      error,
      '/api/admin/patvirtinti.php',
      { type, id: place.id, approve: !approved },
      (result) => {
        place.approvedAt = result.approvedAt;
        if (result.approvedAt) place.rejectedAt = null;
      },
    ),
  );

  const actions = el('div', 'adm-actions');
  // Mokytoją, kurį jau patvirtino jo mokykla, komandai tvirtinti nereikia (mygtuko nerodome).
  if (place.schoolConfirmed && !place.approvedAt) {
    badge.textContent = t('adm.schoolConfirmed', language);
    actions.append(badge);
  } else if (!approved && place.emailVerified === false) {
    // Kol žmogus nepaspaudė nuorodos laiške, nežinome, ar paštas tikrai jo, todėl tvirtinti negalima.
    actions.append(badge, el('span', 'p-badge p-badge-pending', t('verify.badge', language)));
  } else {
    actions.append(badge, approve);
  }
  const key = `${type}:${place.id}`;
  // Atmesti galima tik paleidus migraciją 005 (serveris praneša canReject). Mokytojų neatmetame:
  // nepatvirtintas mokytojas tiesiog negali naudotis klasėmis.
  if (type !== 'teacher' && data.system.canReject && status !== 'rejected' && rejectKey !== key) {
    const reject = placeButton('h-btn-line', 'adm.reject', place, language);
    reject.addEventListener('click', () => {
      rejectKey = key;
      rejectDraft = '';
      renderPlaces(lang());
    });
    actions.append(reject);
  }
  // Atmestą organizaciją ar mokyklą galima ištrinti visai (kartu su paskyra).
  let confirm = null;
  if (status === 'rejected' && type !== 'teacher') {
    const removeKey = `${type}:${place.id}`;
    if (confirmRemoveKey === removeKey) {
      confirm = confirmBox(
        t('adm.deleteAskRejected', language).replace('{name}', place.name),
        error,
        '/api/admin/trinti-atmesta.php',
        { type, id: place.id },
        () => {
          data = withoutPlace(data, type, place);
        },
        language,
      );
    } else {
      actions.append(removeButton(removeKey, place.name, language));
    }
  }
  row.append(main, actions);
  if (rejectKey === key) row.append(rejectForm(type, place, language));
  if (confirm) row.append(confirm);
  row.append(error);
  return row;
}

/** Mygtukas „Ištrinti“ (atmestai organizacijai, mokyklai ar klausimui). Atidaro patvirtinimą. */
function removeButton(removeKey, name, language) {
  const button = el('button', 'h-btn h-btn-small h-btn-line', t('adm.delete', language));
  button.type = 'button';
  button.setAttribute('aria-label', `${t('adm.delete', language)}: ${name}`);
  button.addEventListener('click', () => {
    confirmRemoveKey = removeKey;
    rejectKey = null;
    render(lang());
    // Klaviatūros fokusas pereina į „Taip, ištrinti“.
    document.querySelector('[data-confirm-remove]')?.focus();
  });
  return button;
}

/** Patvirtinimas „Tikrai ištrinti?“ su „Taip, ištrinti“ ir „Atšaukti“. */
function confirmBox(question, error, path, body, apply, language) {
  const box = el('div', 'adm-confirm');
  box.append(el('p', '', question));
  const yes = el('button', 'h-btn h-btn-small adm-btn-danger', t('adm.deleteYes', language));
  yes.type = 'button';
  yes.dataset.confirmRemove = '';
  const no = el('button', 'h-btn h-btn-small h-btn-line', t('adm.cancel', language));
  no.type = 'button';
  no.addEventListener('click', () => {
    confirmRemoveKey = null;
    render(lang());
  });
  yes.addEventListener('click', () =>
    save(yes, error, path, body, () => {
      confirmRemoveKey = null;
      apply();
    }),
  );
  const buttons = el('div', 'adm-actions');
  buttons.append(yes, no);
  box.append(buttons);
  return box;
}

/** Atmetimo forma: priežasties laukelis, „Atmesti ir pranešti“ ir „Atšaukti“. */
function rejectForm(type, place, language) {
  const form = el('form', 'adm-confirm adm-reject');
  form.noValidate = true;
  const fieldId = `atmetimas-${type}-${place.id}`;
  const label = el('label', 'h-field');
  label.htmlFor = fieldId;
  label.append(el('span', '', t('adm.rejectAsk', language).replace('{name}', place.name)));
  const reason = el('textarea', 'p-input');
  reason.id = fieldId;
  reason.name = 'reason';
  reason.rows = 3;
  reason.maxLength = REASON_MAX;
  reason.required = true;
  reason.value = rejectDraft;
  reason.dataset.rejectReason = '';
  const hint = el('span', 'p-small', t('adm.rejectHint', language));
  hint.id = `${fieldId}-hint`;
  const error = el('span', 'h-error');
  error.id = `${fieldId}-error`;
  error.setAttribute('role', 'alert');
  reason.setAttribute('aria-describedby', `${hint.id} ${error.id}`);
  reason.addEventListener('input', () => {
    rejectDraft = reason.value;
  });
  label.append(reason, hint, error);

  const send = el('button', 'h-btn h-btn-small adm-btn-danger', t('adm.rejectYes', language));
  send.type = 'submit';
  const cancel = el('button', 'h-btn h-btn-small h-btn-line', t('adm.cancel', language));
  cancel.type = 'button';
  cancel.addEventListener('click', () => {
    rejectKey = null;
    renderPlaces(lang());
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const problem = rejectionReasonError(reason.value);
    reason.setAttribute('aria-invalid', problem ? 'true' : 'false');
    if (problem) {
      error.textContent = t(problem, lang());
      reason.focus();
      return;
    }
    save(
      send,
      error,
      '/api/admin/atmesti.php',
      { type, id: place.id, reason: reason.value.trim() },
      (result) => {
        rejectKey = null;
        place.approvedAt = null;
        place.rejectedAt = result.rejectedAt;
        place.rejectionReason = result.rejectionReason;
        mailNotice = result.emailSent ? null : place.name;
      },
    );
  });
  const buttons = el('div', 'adm-actions');
  buttons.append(send, cancel);
  form.append(label, buttons);
  return form;
}

function renderPlaces(language) {
  const lists = {
    organization: data?.organizations,
    school: data?.schools,
    teacher: data?.teachers,
  };
  const empty = {
    organization: 'adm.emptyOrg',
    school: 'adm.emptySchool',
    teacher: 'adm.emptyTeacher',
  };
  for (const [type, places] of Object.entries(lists)) {
    const list = document.querySelector(`[data-places="${type}"]`);
    if (!places) {
      list.replaceChildren();
    } else if (places.length === 0) {
      list.replaceChildren(el('li', 'p-small', t(empty[type], language)));
    } else {
      list.replaceChildren(...places.map((place) => placeRow(type, place, language)));
    }
  }
  const notice = document.querySelector('[data-mail-notice]');
  notice.textContent = mailNotice
    ? t('adm.rejectMailFailed', language).replace('{name}', mailNotice)
    : '';
  // Atidarius atmetimo formą, klaviatūros fokusas pereina į priežasties laukelį.
  const reason = document.querySelector('[data-reject-reason]');
  if (reason && document.activeElement !== reason) reason.focus();
}

/** Rolių pasirinkimas užpildomas vieną kartą (select.js jį paverčia gražiu sąrašu). */
function setupRoleSelect(language) {
  const select = document.querySelector('[data-user-role]');
  const value = select.value;
  select.replaceChildren(
    new Option(t('adm.roleAll', language), ''),
    ...ROLES.map((role) => new Option(t(`adm.role.${role}`, language), role)),
  );
  select.value = value;
}

function renderUsers(language) {
  const list = document.querySelector('[data-users]');
  const count = document.querySelector('[data-users-count]');
  if (!data) {
    list.replaceChildren();
    count.textContent = '';
    return;
  }
  const query = document.querySelector('[data-user-search]').value;
  const role = document.querySelector('[data-user-role]').value;
  const found = filterUsers(data.users, query, role);
  count.textContent = t('adm.usersCount', language)
    .replace('{n}', String(found.length))
    .replace('{m}', String(data.users.length));
  if (found.length === 0) {
    list.replaceChildren(el('li', 'p-small', t('adm.emptyUsers', language)));
    return;
  }
  list.replaceChildren(
    ...found.map((user) => {
      const row = el('li', 'g-row adm-row');
      const main = el('div', 'g-row-main');
      main.append(el('p', 'g-row-title', user.name));
      const mail = el('a', 'adm-mail', user.email);
      mail.href = `mailto:${user.email}`;
      main.append(mail);
      const actions = el('div', 'adm-actions');
      actions.append(
        el('span', 'p-badge', t(`adm.role.${user.role}`, language)),
        el('span', 'p-small', dateText(user.createdAt, language)),
      );
      row.append(main, actions);
      if (user.id === data.meId) {
        actions.append(el('span', 'p-badge p-badge-confirmed', t('adm.you', language)));
      } else if (user.role === 'admin' && !data.canDeleteAdmins) {
        // Kitą administratorių ištrinti gali tik vyriausiasis (tą patį tikrina ir serveris).
        actions.append(el('span', 'p-small', t('adm.adminProtected', language)));
      } else {
        row.append(...deleteControls(user, actions, language));
      }
      return row;
    }),
  );
  // Atidarius patvirtinimą, klaviatūros fokusas pereina į „Taip, ištrinti“.
  list.querySelector('[data-confirm-delete]')?.focus();
}

/** Klausimas prieš trinant: su mokytoju, organizacija ar mokykla dingsta ir jų veiklos bei mokinių valandos. */
export function deleteQuestionKey(role) {
  if (role === 'teacher') return 'adm.deleteAskTeacher';
  if (role === 'organization' || role === 'school') return 'adm.deleteAskPlace';
  return 'adm.deleteAsk';
}

/**
 * Trynimas dviem žingsniais: „Ištrinti“ -> klausimas „Tikrai?“ su „Taip, ištrinti“ ir „Atšaukti“.
 * Grąžina papildomas eilutės dalis (patvirtinimo langelį ir klaidos vietą).
 */
function deleteControls(user, actions, language) {
  const error = el('p', 'h-error adm-row-error');
  error.setAttribute('role', 'alert');

  if (confirmDeleteId !== user.id) {
    const remove = el('button', 'h-btn h-btn-small h-btn-line', t('adm.delete', language));
    remove.type = 'button';
    remove.setAttribute('aria-label', `${t('adm.delete', language)}: ${user.name}`);
    remove.addEventListener('click', () => {
      confirmDeleteId = user.id;
      renderUsers(lang());
    });
    actions.append(remove);
    return [error];
  }

  const box = el('div', 'adm-confirm');
  const question = t(deleteQuestionKey(user.role), language);
  box.append(el('p', '', question.replace('{name}', user.name)));
  const yes = el('button', 'h-btn h-btn-small adm-btn-danger', t('adm.deleteYes', language));
  yes.type = 'button';
  yes.dataset.confirmDelete = '';
  const no = el('button', 'h-btn h-btn-small h-btn-line', t('adm.cancel', language));
  no.type = 'button';
  no.addEventListener('click', () => {
    confirmDeleteId = null;
    renderUsers(lang());
  });
  yes.addEventListener('click', () =>
    save(yes, error, '/api/admin/trinti-vartotoja.php', { id: user.id }, () => {
      confirmDeleteId = null;
      data = withoutUser(data, user);
    }),
  );
  const buttons = el('div', 'adm-actions');
  buttons.append(yes, no);
  box.append(buttons);
  return [box, error];
}

function questionRow(question, language) {
  const answered = Boolean(question.answeredAt);
  const row = el('li', `g-row adm-row adm-question${answered ? ' is-answered' : ''}`);
  const main = el('div', 'g-row-main');
  main.append(el('p', 'p-small', `${question.email} · ${dateText(question.createdAt, language)}`));
  // Klausimo tekstas – per textContent (el), todėl jame esantis HTML nevykdomas.
  main.append(el('p', 'adm-question-text', question.message));

  const reply = el('a', 'h-btn h-btn-small h-btn-dark', t('adm.reply', language));
  reply.href = `mailto:${question.email}?subject=${encodeURIComponent('Voluntis')}`;
  const button = el(
    'button',
    'h-btn h-btn-small h-btn-line',
    t(answered ? 'adm.markOpen' : 'adm.markAnswered', language),
  );
  button.type = 'button';
  const error = el('p', 'h-error adm-row-error');
  error.setAttribute('role', 'alert');
  button.addEventListener('click', () =>
    save(
      button,
      error,
      '/api/admin/klausimas.php',
      { id: question.id, answered: !answered },
      (result) => {
        question.answeredAt = result.answeredAt;
      },
    ),
  );
  const badge = el(
    'span',
    `p-badge ${answered ? 'p-badge-confirmed' : 'p-badge-pending'}`,
    t(answered ? 'adm.answered' : 'adm.open', language),
  );
  const actions = el('div', 'adm-actions');
  actions.append(badge, reply, button);
  const removeKey = `question:${question.id}`;
  if (confirmRemoveKey === removeKey) {
    const confirm = confirmBox(
      t('adm.deleteAskQuestion', language).replace('{email}', question.email),
      error,
      '/api/admin/trinti-klausima.php',
      { id: question.id },
      () => {
        data = withoutQuestion(data, question);
      },
      language,
    );
    row.append(main, actions, confirm, error);
  } else {
    actions.append(removeButton(removeKey, question.email, language));
    row.append(main, actions, error);
  }
  return row;
}

function renderQuestions(language) {
  const list = document.querySelector('[data-questions]');
  if (!data) return list.replaceChildren();
  if (data.questions.length === 0) {
    return list.replaceChildren(el('li', 'p-small', t('adm.emptyQuestions', language)));
  }
  list.replaceChildren(...data.questions.map((q) => questionRow(q, language)));
}

function renderSystem(language) {
  const box = document.querySelector('[data-system]');
  if (!data) return box.replaceChildren();
  const { testMode, php, migrations } = data.system;
  const missing = missingMigrations(migrations);
  const item = (labelKey, value, warn = false) => {
    const wrap = el('div', warn ? 'is-warning' : '');
    wrap.append(el('dt', '', t(labelKey, language)), el('dd', '', value));
    return wrap;
  };
  box.replaceChildren(
    item('adm.testMode', t(testMode ? 'adm.testOn' : 'adm.testOff', language)),
    item('adm.php', php),
    item('adm.migrations', migrations.join(', ') || t('adm.none', language)),
    item('adm.missing', missing.join(', ') || t('adm.none', language), missing.length > 0),
  );
}

/** Atsisiunčia „Būsenos“ duomenis (atskirai nuo apžvalgos, kad mygtukas „Atnaujinti“ krautų tik juos). */
async function loadStatus() {
  const button = document.querySelector('[data-status-refresh]');
  button.disabled = true;
  statusState = 'loading';
  renderStatus(lang());
  try {
    const response = await fetch('/api/admin/busena.php', { credentials: 'same-origin' });
    const body = await response.json();
    if (!response.ok || !body.ok) throw new Error(String(response.status));
    status = body;
    statusState = 'ready';
  } catch {
    statusState = 'failed';
  }
  button.disabled = false;
  renderStatus(lang());
}

/** Viena eilutė „pavadinimas – reikšmė“ (dt/dd). warn – geltonas įspėjimo fonas. */
function statusItem(labelKey, value, language, warn = false) {
  const wrap = el('div', warn ? 'is-warning' : '');
  wrap.append(el('dt', '', t(labelKey, language)), el('dd', '', String(value)));
  return wrap;
}

/** Trumpas sakinys virš skilties: viskas gerai arba kas negerai. */
function renderHealth(name, health, language) {
  const line = document.querySelector(`[data-health="${name}"]`);
  line.textContent = statusState === 'ready' ? t(`adm.${name}.${health}`, language) : '';
  line.className = `adm-health is-${health === 'ok' ? 'ok' : 'warning'}`;
  line.hidden = statusState !== 'ready';
}

function renderCron(language) {
  const box = document.querySelector('[data-status="cron"]');
  const cron = status?.cron;
  renderHealth('cron', cronHealth(cron), language);
  if (!cron) return box.replaceChildren();
  const { last } = cron;
  const lastResult = !last
    ? t('adm.none', language)
    : last.ok === null
      ? t('adm.cronUnfinished', language)
      : t(last.ok ? 'adm.cronOk' : 'adm.cronError', language);
  box.replaceChildren(
    statusItem(
      'adm.cronLast',
      last ? agoText(last.minutesAgo, language) : t('adm.none', language),
      language,
    ),
    statusItem('adm.cronResult', lastResult, language, last?.ok === false),
    statusItem(
      'adm.cronLastOk',
      cron.lastOkMinutesAgo === null
        ? t('adm.none', language)
        : agoText(cron.lastOkMinutesAgo, language),
      language,
    ),
    statusItem('adm.cronSent', last?.sent ?? 0, language),
    statusItem('adm.cronRuns', cron.runs24h, language),
    statusItem('adm.cronFailed', cron.failed24h, language, cron.failed24h > 0),
  );
}

function renderMail(language) {
  const box = document.querySelector('[data-status="mail"]');
  const mail = status?.mail;
  renderHealth('mail', mailHealth(mail), language);
  if (!mail) return box.replaceChildren();
  box.replaceChildren(
    statusItem('adm.mailWaiting', mail.waiting, language),
    statusItem('adm.mailRetrying', mail.retrying, language, mail.retrying > 0),
    statusItem('adm.mailFailed', mail.failed, language, mail.failed > 0),
    statusItem('adm.mailSent', mail.sent24h, language),
    statusItem(
      'adm.mailOldest',
      mail.oldestMinutes === null ? t('adm.none', language) : agoText(mail.oldestMinutes, language),
      language,
      mailHealth(mail) === 'late',
    ),
    statusItem(
      'adm.smtp',
      t(status.smtp ? 'adm.smtpOn' : 'adm.smtpOff', language),
      language,
      !status.smtp,
    ),
  );
}

function renderErrors(language) {
  const list = document.querySelector('[data-status="errors"]');
  const errors = status?.errors;
  renderHealth('errors', errorsHealth(errors), language);
  if (!errors) return list.replaceChildren();
  const summary = el(
    'li',
    'adm-errors-summary',
    t('adm.errorsCount', language).replace('{day}', errors.day).replace('{week}', errors.week),
  );
  // Klaidos tekstas iš serverio – tik per textContent (el()).
  const rows = errors.recent.map((item) => {
    const row = el('li', 'adm-error');
    row.append(
      el('code', 'adm-error-message', item.message),
      el(
        'span',
        'p-small',
        t('adm.errorTimes', language)
          .replace('{n}', item.count)
          .replace('{ago}', agoText(item.minutesAgo, language)),
      ),
    );
    return row;
  });
  list.replaceChildren(summary, ...rows);
}

function renderStatus(language) {
  const message = document.querySelector('[data-status-load]');
  message.textContent =
    statusState === 'failed'
      ? t('adm.loadError', language)
      : statusState === 'loading'
        ? t('adm.loading', language)
        : '';
  renderCron(language);
  renderMail(language);
  renderErrors(language);
}

function render(language) {
  document.title = t('adm.pageTitle', language);
  renderSummary(language);
  renderAreas(language);
  renderPlaces(language);
  setupRoleSelect(language);
  renderUsers(language);
  renderQuestions(language);
  renderSystem(language);
  renderStatus(language);
}

// Paieška ir rolės filtras perpiešia tik vartotojų sąrašą.
function setupFilters() {
  document.querySelector('[data-user-search]').addEventListener('input', () => renderUsers(lang()));
  document.querySelector('[data-user-role]').addEventListener('change', () => renderUsers(lang()));
}

// ---------- Meniu: sklandus slinkimas ir žalia juosta po matoma dalimi ----------

const prefersReducedMotion = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/** Viršaus meniu nuorodos į šio puslapio dalis: /admin (viršus), /admin#vartotojai, /admin#klausimai. */
function sectionLinks() {
  return [
    ...document.querySelectorAll(
      ':is(.h-nav, .h-area-links) a[href^="/admin"]:not([data-admin-link])',
    ),
  ].map((link) => {
    const id = link.getAttribute('href').split('#')[1] ?? '';
    return { link, key: id || 'top', target: id ? document.getElementById(id) : null };
  });
}

/** Pažymi aktyvų meniu punktą (aria-current – nuo jo priklauso žalia juosta apačioje). */
function markActive(items, key) {
  for (const item of items) {
    if (item.key === key) item.link.setAttribute('aria-current', 'page');
    else item.link.removeAttribute('aria-current');
  }
}

function setupSectionNav() {
  const items = sectionLinks();
  const header = document.querySelector('[data-site-header]');
  let lockedKey = null; // paspaustas punktas, kol puslapis dar slenka prie jo
  let unlockTimer = 0;

  for (const item of items) {
    item.link.addEventListener('click', (event) => {
      event.preventDefault();
      // Meniu skydelis užsidaro pats (layout.js), kai jame paspaudžiama nuoroda.

      const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
      if (item.target) item.target.scrollIntoView({ behavior, block: 'start' });
      else globalThis.scrollTo({ top: 0, behavior });
      // Fokusas pereina į dalį (klaviatūrai ir ekrano skaitytuvams), bet puslapis nešokteli.
      item.target?.focus({ preventScroll: true });
      globalThis.history.replaceState(null, '', item.link.getAttribute('href'));
      lockedKey = item.key;
      clearTimeout(unlockTimer);
      unlockTimer = setTimeout(unlock, 1500);
      markActive(items, item.key);
    });
  }

  // Slenkant juosta „keliauja“ prie tos dalies, kuri dabar matoma viršutiniame ekrano trečdalyje.
  // Kol vyksta paspaudimo sukeltas slinkimas, juosta lieka ties paspaustu punktu (lockedKey).
  let queued = false;
  const update = () => {
    queued = false;
    if (document.querySelector('main').hidden) return; // turinys dar neparodytas
    if (lockedKey) return markActive(items, lockedKey);
    const page = document.documentElement;
    const atBottom = globalThis.scrollY + globalThis.innerHeight >= page.scrollHeight - 4;
    // Puslapio apačioje paskutinės dalys gali nepakilti iki viršaus – tada tinka bet kuri matoma.
    const offset = atBottom
      ? globalThis.innerHeight
      : Math.max(header.getBoundingClientRect().height + 32, globalThis.innerHeight * 0.35);
    const sections = items.map((item) => ({
      key: item.key,
      top: item.target ? item.target.getBoundingClientRect().top : -Infinity,
    }));
    markActive(items, pickActiveSection(sections, offset));
  };
  globalThis.addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    },
    { passive: true },
  );
  // Slinkimas baigėsi: juosta vėl seka ekraną (scrollend nepalaiko senesnės naršyklės – tada laikmatis).
  function unlock() {
    clearTimeout(unlockTimer);
    lockedKey = null;
    update();
  }
  globalThis.addEventListener('scrollend', unlock);
  refreshActiveSection = update;
  update();
}

if (document.querySelector('.page-admin')) {
  setupPage({ page: 'admin', render });
  setupSectionNav();
  setupFilters();
  document.querySelector('[data-status-refresh]').addEventListener('click', loadStatus);
  load();
  loadStatus();
}
