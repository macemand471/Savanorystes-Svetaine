// Mokytojo erdvė (mokytojas/index.html): kelios klasės, mokinių valandos, mokyklos veiklų
// valandų tvirtinimas, organizacijų patvirtintų valandų peržiūra, eksportas ir naujos mokyklos veiklos kūrimas (veiklų sąrašas – mokytojas/veiklos.html).
// Puslapį mato tik prisijungęs mokytojas (žr. guardArea faile layout.js).
// Klasės ir jų mokiniai – iš duomenų bazės (/api/mokytojas/klases.php). Pavyzdinių klasių nerodome:
// kol serveris nepasiruošęs, matomos tik šioje naršyklėje sukurtos klasės (arba „Dar neturite klasių“).
// Mokyklos veiklų valandos, laukiančios patvirtinimo, irgi ateina su klasėmis (migracija 011).
// Skelbimai klasėms – /api/mokytojas/skelbimai.php (migracija 014); naršyklėje sukurtoms klasėms
// jie laikomi tik naršyklėje.
// Mokinių prašymai prisijungti prie klasės (migracija 012) ir mokinio šalinimas – /api/mokytojas/mokinys.php.
// Tas pats skriptas veikia ir mokyklos erdvėje (mokykla/index.html, <body data-area="school">):
// mokykla kuria veiklas tik savo mokiniams (klases kuria tik mokytojai), serveris filtruoja pagal prisijungusį vartotoją.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { countText, t } from './i18n.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  isSchoolArea,
  openDialog,
  setupDialog,
  setupPage,
  showFormErrors,
  todayIso,
} from './layout.js';
import { formatDate } from './filter.js';
import {
  addAnnouncement,
  announcementsFor,
  deleteAnnouncement,
  fetchAnnouncements,
  loadAnnouncements,
  postAnnouncement,
  removeAnnouncement,
  validateAnnouncement,
} from './classAnnouncements.js';
import {
  classToDocx,
  classToXlsx,
  downloadDocx,
  downloadXlsx,
  generateClassCode,
  hoursBySource,
  progressPercent,
  studentStatus,
} from './progress.js';
import { parseNumber, validateClassEdit, validateNewClass } from './validate.js';
import {
  fetchSchoolActivities,
  setupActivityDialog,
  showSchoolApproval,
} from './schoolActivities.js';
import { loadSchoolTeachers, renderSchoolTeachers, setupTeacherInvite } from './schoolTeachers.js';
import { askDeleteClass } from './classDelete.js';
import { loadSchoolClasses, renderSchoolClasses } from './schoolClasses.js';
import {
  fetchTeacherClasses,
  fromServer,
  gradeMismatch,
  joinLink,
  loadAllClasses,
  saveClassEdit,
  saveCreatedClass,
  studentFromRequest,
  waitingText,
} from './teacherClasses.js';
import { postJson } from './auth.js';
import { qrFileName, qrPngBlob, qrSvg } from './qr.js';

const TABS = ['students', 'requests', 'pending', 'announcements', 'export'];

// Mokslo metai, rodomi viršuje šalia mokyklos pavadinimo.
const SCHOOL_YEAR = '2026–2027';

// Šioje naršyklėje sukurtos klasės (kopijos, kad galėtume keisti sąrašus). Jas rodome tik tada,
// kai serveris atsakė, kad tikrų klasių dar nėra (migracija nepaleista, mokytojas nepatvirtintas).
function localClasses() {
  return loadAllClasses().map((c) => ({
    ...c,
    students: c.students.map((s) => ({ ...s, confirmed: [...s.confirmed] })),
    pending: [...c.pending],
    requests: [...c.requests],
  }));
}

// Puslapio būsena. Kol serveris neatsakė, klasių sąrašas tuščias ir skiltis „Klasės“ paslėpta.
let classes = [];
let classesLoaded = false;
let selectedId;
let activeTab = 'students';
// true – klasės saugomos duomenų bazėje (kuriame ir keičiame per API).
let fromDatabase = false;
// Visų klasių skelbimai. Naršyklėje sukurtoms klasėms – iš naršyklės, tikroms – iš duomenų bazės.
let announcements = loadAnnouncements();

const lang = () => document.documentElement.lang;
// true – tai mokyklos erdvė (/mokykla), ne mokytojo. Skiriasi tik keli tekstai ir nuorodos.
const inSchool = isSchoolArea();

/**
 * Klaidos raktas, kai serveris neišsaugojo: mokyklos dar nepatvirtino komanda, mokytojo dar
 * nepatvirtino mokykla ar komanda, arba bendra klaida.
 */
function saveErrorKey(data) {
  return ['sch.notApproved', 'tch.notApproved'].includes(data.error)
    ? data.error
    : 'tch.saveFailed';
}
// Mokytojo mokykla iš serverio (/api/vartotojas.php). Kol neatėjo – tuščia (viršuje tik mokslo metai).
let schoolName = '';
// true – mokykla patvirtino šį mokytoją ir mato jo klases (migracija 015). Mokytojui tai parodome viršuje.
let schoolSeesClasses = false;
const number = (n, language) => n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
const hoursText = (n, language) => `${number(n, language)} ${t('teachers.hoursShort', language)}`;
const selectedClass = () => classes.find((c) => c.id === selectedId);
/** Kiek klasės mokinių jau įvykdė normą. */
export function doneCount(klass) {
  return klass.students.filter((s) => s.confirmedHours >= klass.requiredHours).length;
}

/** Visų klasių suvestinė viršuje: klasės, mokiniai, įvykdę normą ir laukiantys prašymai. */
export function teacherTotals(list) {
  return {
    classes: list.length,
    students: list.reduce((sum, c) => sum + c.students.length, 0),
    done: list.reduce((sum, c) => sum + doneCount(c), 0),
    waiting: list.reduce((sum, c) => sum + c.pending.length, 0),
  };
}

// ---------- Viršus ----------

function renderHead(language) {
  const meta = [schoolName, `${SCHOOL_YEAR} ${t('tch.schoolYear', language)}`].filter(Boolean);
  if (schoolSeesClasses) meta.push(t('tch.schoolSees', language));
  document.querySelector('[data-teacher-meta]').textContent = meta.join(' · ');
  // Mokyklai čia rodome laukiančius mokytojus – juos suskaičiuoja schoolTeachers.js.
  if (inSchool) return;
  const { waiting } = teacherTotals(classes);
  // Kol klasės kraunasi, skaičiaus nerodome (kad nešokinėtų iš 0 į tikrą).
  document.querySelector('[data-waiting-count]').textContent = classesLoaded ? String(waiting) : '';
  // Žodžiai po skaičiumi keičiasi pagal jį: 1 prašymas, 4 prašymai, 12 prašymų.
  document.querySelector('[data-waiting-text]').textContent = classesLoaded
    ? waitingText(waiting, language)
    : '';
}

// ---------- Klasių kortelės ----------

function selectClass(id) {
  selectedId = id;
  render(lang());
  document.querySelector(`[data-class-id="${id}"]`)?.focus();
}

function renderClassCards(language) {
  document.querySelector('[data-classes]').replaceChildren(
    ...classes.map((klass) => {
      const item = el('li');
      const card = el('button', 'm-class-card');
      card.type = 'button';
      card.dataset.classId = String(klass.id);
      card.setAttribute('aria-pressed', String(klass.id === selectedId));
      card.addEventListener('click', () => selectClass(klass.id));

      const top = el('span', 'm-class-card-top');
      top.append(el('span', 'm-class-card-name', klass.name));
      if (klass.pending.length > 0) {
        top.append(
          el(
            'span',
            'p-badge p-badge-pending',
            `${klass.pending.length} ${t('tch.classWaiting', language)}`,
          ),
        );
      }
      if (klass.requests.length > 0) {
        top.append(
          el(
            'span',
            'p-badge p-badge-pending',
            t('tch.classRequests', language).replace('{n}', String(klass.requests.length)),
          ),
        );
      }
      const done = doneCount(klass);
      const bar = el('span', 'p-bar');
      bar.setAttribute('aria-hidden', 'true');
      const fill = el('span');
      // Tuščia klasė – tuščia juosta (ne pilna, nors „0 iš 0“ formaliai būtų 100 %).
      const percent =
        klass.students.length === 0 ? 0 : progressPercent(done, klass.students.length);
      fill.style.width = `${percent}%`;
      bar.append(fill);

      card.append(
        top,
        el(
          'span',
          'm-class-card-meta',
          countText(klass.students.length, 'teachers.students', language),
        ),
        bar,
        el(
          'span',
          'm-class-card-meta',
          t('tch.classDone', language)
            .replace('{n}', String(done))
            .replace('{m}', String(klass.students.length)),
        ),
      );
      item.append(card);
      return item;
    }),
  );
}

// ---------- Pasirinktos klasės skiltys ----------

function selectTab(name, focus = false) {
  activeTab = name;
  for (const tab of TABS) {
    const button = document.getElementById(`tab-${tab}`);
    const selected = tab === name;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.getElementById(`panel-${tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
}

function setupTabs() {
  for (const tab of TABS) {
    document.getElementById(`tab-${tab}`).addEventListener('click', () => selectTab(tab));
  }
  // Rodyklės kairėn ir dešinėn pereina tarp skilčių (kaip įprasta skirtukams).
  document.querySelector('[role=tablist]').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (TABS.indexOf(activeTab) + step + TABS.length) % TABS.length;
    selectTab(TABS[next], true);
  });
  selectTab(activeTab);
}

function renderClassHead(klass, language) {
  document.querySelector('[data-class-name]').textContent = klass.name;
  document.querySelector('[data-class-year]').textContent =
    `${countText(klass.students.length, 'teachers.students', language)} · ${t('teachers.norm', language)}: ${hoursText(klass.requiredHours, language)}`;
  document.querySelector('[data-class-code]').textContent = klass.joinCode;
  document.querySelector('[data-class-desc]').textContent = klass.description;
  // „Ištrinti klasę“ – tik mokyklos erdvėje ir tik tikroms (duomenų bazės) klasėms.
  const remove = document.querySelector('[data-delete-class]');
  if (remove) remove.hidden = !(inSchool && fromDatabase);
}

/**
 * Po mokinio vardu (tik tikriems mokiniams iš duomenų bazės): klasė, gimimo metai ir ar dar laukiama
 * tėvų sutikimo. Taip mokytojas gali pastebėti, jei mokinio amžius ar klasė nurodyti netiksliai.
 */
export function studentMeta(student, language) {
  const parts = [];
  if (student.grade)
    parts.push(t('register.gradeN', language).replace('{n}', String(student.grade)));
  if (student.birthYear) {
    parts.push(t('tch.birthYear', language).replace('{y}', String(student.birthYear)));
  }
  if (student.consent === 'pending') parts.push(t('tch.consentPending', language));
  // Jaunesniam nei 14 m. – kokiu adresu atėjo tėvų sutikimas (kad mokytojas pastebėtų, jei ne tėvų).
  else if (student.parentEmail)
    parts.push(t('tch.consentFrom', language).replace('{email}', student.parentEmail));
  return parts.join(' · ');
}

function renderStudents(klass, language) {
  const tbody = document.querySelector('[data-students]');
  if (klass.students.length === 0) {
    const row = el('tr');
    const cell = el('td', 't-empty', t('teachers.noStudents', language));
    cell.colSpan = 4;
    row.append(cell);
    tbody.replaceChildren(row);
    return;
  }
  tbody.replaceChildren(
    ...klass.students.map((student) => {
      const percent = progressPercent(student.confirmedHours, klass.requiredHours);
      const status = studentStatus(student.confirmedHours, klass.requiredHours);
      const row = el('tr');

      const bar = el('div', 'p-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-label', student.name);
      const fill = el('span');
      fill.style.width = `${percent}%`;
      bar.append(fill);
      // Juosta ir skaičius – vidiniame bloke, kad langelis liktų tikru lentelės langeliu
      // (tada visų stulpelių apatinės linijos sutampa).
      const hours = el('td');
      const hoursInner = el('div', 't-hours');
      hours.append(hoursInner);
      const amount = `${number(student.confirmedHours, language)} / ${hoursText(klass.requiredHours, language)}`;
      hoursInner.append(bar, el('span', '', amount));

      const state = el('td');
      state.append(
        el('span', `p-badge p-badge-${status}`, t(`teachers.status.${status}`, language)),
      );
      // Kiek iš visų valandų patvirtino organizacijos (mokytojas jų netvirtina, tik mato).
      const fromOrgs = hoursBySource(student.confirmed).organization;
      hours.append(
        el(
          'span',
          't-hours-from',
          `${t('tch.fromOrgs', language)}: ${hoursText(fromOrgs, language)}`,
        ),
      );

      // Vardas – mygtukas: atidaro langą su visomis mokinio patvirtintomis valandomis.
      const name = el('th');
      name.scope = 'row';
      const open = el('button', 't-student-link', student.name);
      open.type = 'button';
      open.dataset.studentId = String(student.id);
      open.setAttribute('aria-label', `${student.name}: ${t('tch.seeHours', language)}`);
      open.addEventListener('click', () => showStudentHours(student, open));
      name.append(open);
      const meta = studentMeta(student, language);
      if (meta) name.append(el('span', 't-student-meta', meta));
      const actions = el('td', 't-student-actions');
      // Jaunesnio nei 14 m. mokinio tėvų sutikimą mokytojas gali panaikinti (tik tikriems mokiniams).
      if (fromDatabase && student.parentEmail && student.consent === 'ok') {
        actions.append(studentActionButton(student, 'revoke'));
      }
      actions.append(studentActionButton(student, 'remove'));
      row.append(name, hours, state, actions);
      return row;
    }),
  );
}

// ---------- Mokinio šalinimas iš klasės ----------

/**
 * Mygtukas „Pašalinti“ (kind 'remove') arba „Panaikinti sutikimą“ (kind 'revoke').
 * Paspaudus po mokinio eilute paklausiama, ar tikrai.
 */
function studentActionButton(student, kind) {
  const language = lang();
  const button = el('button', 'g-link', t(`tch.${kind}`, language));
  button.type = 'button';
  button.setAttribute('aria-label', `${t(`tch.${kind}`, language)}: ${student.name}`);
  button.addEventListener('click', () => askStudentAction(student, button, kind));
  return button;
}

/**
 * Klausimas („Pašalinti … iš klasės?“ arba „Panaikinti tėvų sutikimą?“) su „Taip“ ir „Ne“ – atskiroje
 * eilutėje per visą lentelės plotį po mokinio eilute (siaurame langelyje tekstas netilptų).
 */
function askStudentAction(student, button, kind) {
  const language = lang();
  const row = button.closest('tr');
  if (row.nextElementSibling?.classList.contains('t-remove-row')) return; // jau klausiame
  const label = (key) => `${t(key, language)}: ${student.name}`;
  const askRow = el('tr', 't-remove-row');
  const cell = el('td');
  cell.colSpan = 4;
  const yes = el('button', 'h-btn h-btn-small g-danger', t(`tch.${kind}Yes`, language));
  yes.type = 'button';
  yes.setAttribute('aria-label', label(`tch.${kind}Yes`));
  yes.addEventListener(
    'click',
    () => (kind === 'remove' ? removeStudent(student, yes) : revokeConsent(student, yes)),
    { once: true },
  );
  const no = el('button', 'h-btn h-btn-line h-btn-small', t(`tch.${kind}No`, language));
  no.type = 'button';
  no.setAttribute('aria-label', label(`tch.${kind}No`));
  no.addEventListener('click', () => {
    askRow.remove();
    button.focus();
  });
  const ask = el('div', 't-remove-ask');
  ask.append(
    el('p', 'g-row-ask', t(`tch.${kind}Ask`, language).replace('{name}', student.name)),
    yes,
    no,
  );
  cell.append(ask);
  askRow.append(cell);
  row.after(askRow);
  no.focus();
}

/**
 * Siunčia mokytojo veiksmą su mokiniu serveriui ('approve', 'reject', 'remove', 'revokeConsent').
 * Grąžina, ar pavyko.
 */
async function saveStudentAction(action, studentId) {
  if (!fromDatabase) return true; // naršyklėje sukurtos klasės – keičiame tik puslapyje
  try {
    const { data } = await postJson('/api/mokytojas/mokinys.php', { action, studentId });
    return data.ok === true;
  } catch {
    return false;
  }
}

/** Pašalina mokinį iš pasirinktos klasės (jo paskyra ir patvirtintos valandos lieka). */
async function removeStudent(student, button) {
  button.disabled = true;
  const status = document.querySelector('[data-class-status]');
  if (!(await saveStudentAction('remove', student.id))) {
    flashStatus(status, t('tch.saveFailed', lang()), 8000);
    render(lang());
    return;
  }
  const klass = selectedClass();
  klass.students = klass.students.filter((s) => s.id !== student.id);
  // Jo laukiančios mokyklos veiklų valandos šiai klasei nebeaktualios.
  klass.pending = klass.pending.filter((p) => p.studentId !== student.id);
  render(lang());
  flashStatus(status, `${t('tch.removed', lang())}: ${student.name}`);
  document.getElementById('tab-students').focus();
}

/**
 * Panaikina jaunesnio nei 14 m. mokinio tėvų sutikimą. Mokinys vėl matys „Laukiame tėvų sutikimo“,
 * o į veiklas užsirašyti galės tik tėvams vėl paspaudus „Sutinku“.
 */
async function revokeConsent(student, button) {
  button.disabled = true;
  const status = document.querySelector('[data-class-status]');
  if (!(await saveStudentAction('revokeConsent', student.id))) {
    flashStatus(status, t('tch.saveFailed', lang()), 8000);
    render(lang());
    return;
  }
  student.consent = 'pending';
  render(lang());
  flashStatus(status, `${t('tch.revoked', lang())}: ${student.name}`);
  document.getElementById('tab-students').focus();
}

// ---------- Mokinių prašymai prisijungti prie klasės ----------

/** Priima (approve = true) arba atmeta mokinio prašymą. */
async function decideRequest(request, approve) {
  const status = document.querySelector('[data-class-status]');
  if (!(await saveStudentAction(approve ? 'approve' : 'reject', request.id))) {
    flashStatus(status, t('tch.saveFailed', lang()), 8000);
    render(lang()); // mygtukai vėl veikia
    return;
  }
  const language = lang();
  const klass = selectedClass();
  klass.requests = klass.requests.filter((r) => r !== request);
  if (approve) {
    klass.students.push(studentFromRequest(request));
    // Jei mokinys buvo kitoje šio mokytojo klasėje – iš ten jis išeina.
    for (const other of classes) {
      if (other !== klass) other.students = other.students.filter((s) => s.id !== request.id);
    }
  }
  render(language);
  const key = approve ? 'tch.accepted' : 'tch.declined';
  flashStatus(status, `${t(key, language)}: ${request.name}`);
  const next =
    document.querySelector('[data-requests] button') ?? document.getElementById('tab-requests');
  next.focus();
}

function renderRequests(klass, language) {
  const list = document.querySelector('[data-requests]');
  const count = document.querySelector('[data-requests-count]');
  count.textContent = String(klass.requests.length);
  count.hidden = klass.requests.length === 0;

  if (klass.requests.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t('tch.requestsEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...klass.requests.map((request) => {
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      const details = [studentMeta(request, language)];
      if (request.requestedAt) {
        details.push(
          t('tch.requestedOn', language).replace(
            '{date}',
            formatDate(request.requestedAt, language),
          ),
        );
      }
      who.append(
        el('strong', '', request.name),
        el('span', '', details.filter(Boolean).join(' · ')),
      );
      // Mokinys nurodė kitą klasę (pvz. 6, o klasė – 7A): gal suklydo kodu, gal ne jūsų mokinys.
      if (gradeMismatch(klass.name, request.grade)) {
        who.append(
          el(
            'span',
            't-grade-warn',
            t('tch.gradeMismatch', language)
              .replace('{grade}', String(request.grade))
              .replace('{class}', klass.name),
          ),
        );
      }
      const actions = el('div', 'p-actions');
      const button = (className, key, approve) => {
        const node = el('button', className, t(key, language));
        node.type = 'button';
        node.setAttribute('aria-label', `${t(key, language)}: ${request.name}`);
        node.addEventListener('click', () => decideRequest(request, approve), { once: true });
        return node;
      };
      actions.append(
        button('h-btn h-btn-green h-btn-small', 'tch.accept', true),
        button('h-btn h-btn-line h-btn-small', 'tch.decline', false),
      );
      row.append(who, actions);
      return row;
    }),
  );
}

/**
 * Patvirtina arba atmeta mokinio valandas už mokyklos veiklą. Su duomenų baze – pirmiausia
 * išsaugo serveryje (/api/mokytojas/mokyklos-valanda.php), su naršyklėje sukurtomis klasėmis – tik puslapyje.
 */
async function decide(item, confirmed) {
  if (fromDatabase) {
    const saved = await saveDecision(item.id, confirmed);
    if (!saved) {
      flashStatus(document.querySelector('[data-class-status]'), t('tch.saveFailed', lang()), 8000);
      render(lang()); // mygtukai vėl veikia
      return;
    }
  }
  const language = lang();
  const klass = selectedClass();
  const student = klass.students.find((s) => s.id === item.studentId);
  klass.pending = klass.pending.filter((p) => p !== item);
  if (confirmed) {
    student.confirmed.push({
      source: 'school',
      activity: item.activity,
      date: item.date,
      hours: item.hours,
    });
    student.confirmedHours += item.hours;
  }
  const label = confirmed
    ? `${t('teachers.confirmed', language)}: ${student.name} +${hoursText(item.hours, language)}`
    : `${t('teachers.rejected', language)}: ${student.name}`;
  render(language);
  flashStatus(document.querySelector('[data-class-status]'), label);
  // Fokusą perkeliame į kitą eilutę, kad klaviatūros naudotojas nepasimestų.
  const next =
    document.querySelector('[data-pending] button') ?? document.getElementById('tab-pending');
  next.focus();
}

/** Išsaugo mokytojo sprendimą serveryje. Grąžina, ar pavyko. */
async function saveDecision(registrationId, confirmed) {
  try {
    const { data } = await postJson('/api/mokytojas/mokyklos-valanda.php', {
      action: confirmed ? 'confirm' : 'reject',
      id: registrationId,
    });
    return data.ok === true;
  } catch {
    return false;
  }
}

function renderPending(klass, language) {
  const list = document.querySelector('[data-pending]');
  const count = document.querySelector('[data-pending-count]');
  count.textContent = String(klass.pending.length);
  count.hidden = klass.pending.length === 0;

  if (klass.pending.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t('teachers.pendingEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...klass.pending.map((item) => {
      const student = klass.students.find((s) => s.id === item.studentId);
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      who.append(
        el('strong', '', student.name),
        el(
          'span',
          '',
          `${item.activity[language] ?? item.activity.lt} · ${formatDate(item.date, language)}`,
        ),
      );
      const hours = el('span', 't-pending-hours', `+${hoursText(item.hours, language)}`);
      const actions = el('div', 'p-actions');
      const button = (className, key, confirmed) => {
        const node = el('button', className, t(key, language));
        node.type = 'button';
        node.setAttribute('aria-label', `${t(key, language)}: ${student.name}`);
        node.addEventListener('click', () => decide(item, confirmed), { once: true });
        return node;
      };
      actions.append(
        button('h-btn h-btn-green h-btn-small', 'teachers.confirm', true),
        button('h-btn h-btn-line h-btn-small', 'teachers.reject', false),
      );
      row.append(who, hours, actions);
      return row;
    }),
  );
}

function exportHeaders(language) {
  return [
    t('teachers.student', language),
    t('teachers.exportClass', language),
    t('teachers.hours', language),
    t('teachers.norm', language),
    t('teachers.exportProgress', language),
    t('teachers.status', language),
  ];
}

/** Būsenų tekstai failui: „Įvykdyta“, „Vyksta“, „Nepradėta“. */
function exportStatusLabels(language) {
  return {
    done: t('teachers.status.done', language),
    progress: t('teachers.status.progress', language),
    notStarted: t('teachers.status.notStarted', language),
  };
}

/** Antros failo dalies (veiklos dienynui) stulpeliai – ta pačia eile, kaip vedama į el. dienyną. */
function diaryHeaders(language) {
  return ['date', 'activity', 'partner', 'hours', 'count', 'students'].map((name) =>
    t(`teachers.diary.${name}`, language),
  );
}

function renderExport(language) {
  const items = (names) => names.map((name) => el('li', '', name));
  document.querySelector('[data-columns]').replaceChildren(...items(exportHeaders(language)));
  document.querySelector('[data-diary-columns]').replaceChildren(...items(diaryHeaders(language)));
}

/** Failo tekstai pasirinkta kalba (tie patys Excel ir Word failui). */
function exportLabels(language) {
  return {
    title: t('teachers.exportTitle', language),
    dateLabel: t('teachers.exportDate', language),
    date: todayIso(),
    headers: exportHeaders(language),
    status: exportStatusLabels(language),
    doneLabel: t('teachers.exportDone', language),
    of: t('teachers.exportOf', language),
    language,
    diary: {
      sheetName: t('teachers.diary.sheet', language),
      title: t('teachers.diary.title', language),
      note: t('teachers.diary.note', language),
      headers: diaryHeaders(language),
      empty: t('teachers.diary.empty', language),
      school: schoolName || t('teachers.diary.school', language),
    },
    // Word faile skaičiai – tekstas, todėl lietuviškai su kableliu: 4,5.
    formatNumber: (n) => n.toLocaleString(language === 'lt' ? 'lt-LT' : 'en-GB'),
  };
}

/** Excel failas: tvarkinga lentelė, kurią patogu skaityti ir skaičiuoti. */
function downloadClassExcel() {
  const language = lang();
  const klass = selectedClass();
  downloadXlsx(`voluntis-${klass.name}.xlsx`, classToXlsx(klass, exportLabels(language)));
  flashStatus(document.querySelector('[data-class-status]'), t('teachers.downloaded', language));
}

/** Word failas: ta pati lentelė dokumente, patogu spausdinti ar siųsti. */
function downloadClassWord() {
  const language = lang();
  const klass = selectedClass();
  downloadDocx(`voluntis-${klass.name}.docx`, classToDocx(klass, exportLabels(language)));
  flashStatus(document.querySelector('[data-class-status]'), t('teachers.downloaded', language));
}

async function copyCode() {
  const status = document.querySelector('[data-class-status]');
  try {
    await navigator.clipboard.writeText(selectedClass().joinCode);
    flashStatus(status, t('teachers.copied', lang()));
  } catch {
    flashStatus(status, t('teachers.copyFailed', lang()), 6000);
  }
}

// ---------- Vieno mokinio valandos ----------

/** Viena patvirtinta veikla: pavadinimas, kas patvirtino (organizacija) ir data, valandos. */
function recordRow(record, language) {
  const row = el('li', 't-record');
  const what = el('div', 't-record-what');
  const details = [formatDate(record.date, language)];
  if (record.organization) {
    details.unshift(record.organization[language] ?? record.organization.lt);
  }
  what.append(
    el('strong', '', record.activity[language] ?? record.activity.lt),
    el('span', 'p-small', details.join(' · ')),
  );
  row.append(what, el('span', 't-pending-hours', hoursText(record.hours, language)));
  return row;
}

/** Vienos grupės (organizacijų arba mokyklos) sąrašas; naujausios veiklos viršuje. */
function renderRecords(list, records, emptyKey, language) {
  if (records.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t(emptyKey, language)));
    return;
  }
  const newestFirst = [...records].sort((a, b) => b.date.localeCompare(a.date));
  list.replaceChildren(...newestFirst.map((record) => recordRow(record, language)));
}

let shownStudent = null;

function renderStudentHours(language) {
  if (!shownStudent) return;
  const klass = selectedClass();
  const records = shownStudent.confirmed;
  const totals = hoursBySource(records);
  document.querySelector('[data-hours-name]').textContent = shownStudent.name;
  document.querySelector('[data-hours-meta]').textContent =
    `${klass.name} · ${number(totals.total, language)} / ${hoursText(klass.requiredHours, language)}`;
  document.querySelector('[data-hours-org-total]').textContent = hoursText(
    totals.organization,
    language,
  );
  document.querySelector('[data-hours-school-total]').textContent = hoursText(
    totals.school,
    language,
  );
  renderRecords(
    document.querySelector('[data-hours-org]'),
    records.filter((r) => r.source === 'organization'),
    'tch.orgHoursEmpty',
    language,
  );
  renderRecords(
    document.querySelector('[data-hours-school]'),
    records.filter((r) => r.source === 'school'),
    'tch.schoolHoursEmpty',
    language,
  );
}

function showStudentHours(student, opener) {
  shownStudent = student;
  renderStudentHours(lang());
  const dialog = document.getElementById('mokinio-valandos');
  // Uždarius langą fokusas grįžta į mokinio vardą (ieškome iš naujo, nes lentelė galėjo persipiešti).
  dialog.addEventListener(
    'close',
    () => {
      shownStudent = null;
      const again = document.querySelector(`[data-student-id="${student.id}"]`);
      (again ?? opener).focus();
    },
    { once: true },
  );
  openDialog(dialog);
}

// ---------- Nauja klasė ----------

/**
 * Nauja klasė: duomenų bazėje (kodą sugeneruoja serveris) arba, kol migracija nepaleista,
 * šioje naršyklėje. Grąžina klasę arba { errors } (klaidų raktai laukams).
 */
async function createClass(name) {
  if (!fromDatabase) {
    const klass = {
      id: Math.max(0, ...classes.map((c) => c.id)) + 1,
      name,
      joinCode: generateClassCode(),
      requiredHours: classes[0]?.requiredHours ?? 10,
      description: '',
      students: [],
      pending: [],
      requests: [],
    };
    saveCreatedClass(klass); // kad klasė neišnyktų ir mokinys galėtų prisijungti su kodu
    return klass;
  }
  const { data } = await postJson('/api/mokytojas/klase.php', { action: 'create', name });
  if (data.ok) return fromServer(data.class);
  return { errors: data.errors ?? { className: saveErrorKey(data) } };
}

function setupNewClass() {
  const dialog = document.getElementById('nauja-klase');
  if (!dialog) return; // mokyklos erdvėje klasių nekuriama – ten šio lango nėra
  setupDialog(dialog);
  const form = document.querySelector('[data-new-class]');
  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return; // dvigubas paspaudimas – antros klasės nekuriame
    const language = lang();
    const values = Object.fromEntries(new FormData(form));
    // Tikriname tik pavadinimą: mokyklą žino serveris (laukelio „Mokykla“ šioje formoje nėra).
    const errors = validateNewClass({ ...values, school: '-' });
    if (showFormErrors(form, ['className'], errors, language)) {
      form.elements.className.focus();
      return;
    }
    submit.disabled = true;
    let klass;
    try {
      klass = await createClass(values.className.trim());
    } catch {
      klass = { errors: { className: 'tch.saveFailed' } };
    }
    submit.disabled = false;
    if (klass.errors) {
      showFormErrors(form, ['className'], klass.errors, language);
      form.elements.className.focus();
      return;
    }
    classes.push(klass);
    selectedId = klass.id;
    form.reset();
    dialog.close();
    // Naujoje klasėje pirmiausia rodome mokinius (o ne paskutinę atvertą skiltį, pvz., skelbimus).
    selectTab('students');
    render(language);
    flashStatus(
      document.querySelector('[data-class-status]'),
      `${t('teachers.created', language)}: ${klass.joinCode}`,
      8000,
    );
    document.querySelector(`[data-class-id="${klass.id}"]`)?.focus();
  });
}

// ---------- QR kodas klasei ----------

/** Langas su dideliu QR kodu ir klasės kodu: mokiniai nuskaito telefonu nuo ekrano ar lentos. */
function setupQr() {
  const dialog = document.getElementById('klases-qr');
  setupDialog(dialog);
  document.querySelector('[data-show-qr]').addEventListener('click', () => {
    const language = lang();
    const klass = selectedClass();
    const label = t('tch.qrLabel', language).replace('{name}', klass.name);
    document.querySelector('[data-qr-title]').textContent = t('tch.qrTitle', language).replace(
      '{name}',
      klass.name,
    );
    document.querySelector('[data-qr-code]').textContent = klass.joinCode;
    document
      .querySelector('[data-qr-image]')
      .replaceChildren(qrSvg(joinLink(klass.joinCode), label));
    openDialog(dialog);
  });
  // PNG su užrašu apačioje: tinka spausdinti, įdėti į skaidrę ar dokumentą.
  const download = document.querySelector('[data-qr-download]');
  download.addEventListener('click', async () => {
    if (download.disabled) return;
    const language = lang();
    const klass = selectedClass();
    const caption = t('tch.qrCaption', language)
      .replace('{name}', klass.name)
      .replace('{code}', klass.joinCode);
    download.disabled = true;
    try {
      const blob = await qrPngBlob(joinLink(klass.joinCode), caption);
      const link = el('a');
      link.href = URL.createObjectURL(blob);
      link.download = qrFileName(klass.name);
      document.body.append(link); // Firefox ir Safari spaudžia tik puslapyje esančią nuorodą
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      flashStatus(document.querySelector('[data-qr-status]'), t('tch.qrDownloadFailed', language));
    } finally {
      download.disabled = false;
    }
  });
}

// ---------- Skelbimai klasei ----------

/** Pasirinktos klasės skelbimai: data, tekstas ir „Ištrinti“. */
function renderAnnouncements(klass, language) {
  const list = document.querySelector('[data-announcements]');
  const items = announcementsFor(klass.id, announcements);
  if (items.length === 0) {
    list.replaceChildren(el('li', 'g-empty', t('tch.announcementsEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...items.map((item) => {
      const row = el('li', 'm-announcement');
      const date = el('time', 'p-small', formatDate(item.date, language));
      date.dateTime = item.date;
      // Tekstas per textContent (el), todėl HTML žymės skelbime nevykdomos.
      const text = el('p', 'm-announcement-text', item.text);
      const remove = el('button', 'g-link', t('tch.announcementDelete', language));
      remove.type = 'button';
      remove.setAttribute(
        'aria-label',
        `${t('tch.announcementDelete', language)}: ${formatDate(item.date, language)}`,
      );
      remove.addEventListener('click', async () => {
        remove.disabled = true;
        const deleted = await deleteFromList(item.id);
        const status = document.querySelector('[data-class-status]');
        if (!deleted) {
          remove.disabled = false;
          flashStatus(status, t('tch.saveFailed', lang()));
          return;
        }
        renderAnnouncements(klass, lang());
        flashStatus(status, t('tch.announcementDeleted', lang()));
        document.querySelector('[data-announce-form] textarea').focus();
      });
      row.append(date, text, remove);
      return row;
    }),
  );
}

/**
 * Išsaugo naują skelbimą: tikroms klasėms – duomenų bazėje, kitoms – naršyklėje.
 * Grąžina klaidas ({} – pavyko).
 */
async function saveAnnouncement(classId, text) {
  if (!fromDatabase) {
    addAnnouncement(classId, text, todayIso());
    announcements = loadAnnouncements();
    return {};
  }
  const result = await postAnnouncement(classId, text);
  if (result.errors) return result.errors;
  announcements = [result.announcement, ...announcements];
  return {};
}

/** Ištrina skelbimą (duomenų bazėje arba naršyklėje). Grąžina true, jei pavyko. */
async function deleteFromList(id) {
  if (!fromDatabase) {
    deleteAnnouncement(id);
    announcements = loadAnnouncements();
    return true;
  }
  if (!(await removeAnnouncement(id))) return false;
  announcements = announcements.filter((a) => a.id !== id);
  return true;
}

function setupAnnouncements() {
  const form = document.querySelector('[data-announce-form]');
  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const language = lang();
    const errors = validateAnnouncement(form.elements.text.value);
    if (showFormErrors(form, ['text'], errors, language)) {
      form.elements.text.focus();
      return;
    }
    const klass = selectedClass();
    submit.disabled = true;
    const saveErrors = await saveAnnouncement(klass.id, form.elements.text.value);
    submit.disabled = false;
    if (showFormErrors(form, ['text'], saveErrors, language)) {
      form.elements.text.focus();
      return;
    }
    form.reset();
    renderAnnouncements(klass, language);
    flashStatus(
      document.querySelector('[data-class-status]'),
      `${t('tch.announcementPosted', language)}: ${klass.name}`,
    );
  });
}

// ---------- Klasės redagavimas ----------

const EDIT_FIELDS = ['className', 'requiredHours', 'description'];

/** Įrašo klasės pakeitimus (duomenų bazėje arba naršyklėje). Grąžina klaidas ({} – pavyko). */
async function saveClass(id, changes) {
  if (!fromDatabase) {
    saveClassEdit(id, changes);
    return {};
  }
  try {
    const { data } = await postJson('/api/mokytojas/klase.php', {
      action: 'update',
      id,
      ...changes,
    });
    if (data.ok) return {};
    return data.errors ?? { className: saveErrorKey(data) };
  } catch {
    return { className: 'tch.saveFailed' };
  }
}

function setupEditClass() {
  const dialog = document.getElementById('redaguoti-klase');
  setupDialog(dialog);
  const form = document.querySelector('[data-edit-class-form]');

  // Atidarant langą laukai užpildomi pasirinktos klasės duomenimis.
  document.querySelector('[data-edit-class]').addEventListener('click', () => {
    const klass = selectedClass();
    form.elements.className.value = klass.name;
    form.elements.requiredHours.value = number(klass.requiredHours, lang());
    form.elements.description.value = klass.description;
    showFormErrors(form, EDIT_FIELDS, {}, lang());
    openDialog(dialog);
  });

  const submit = form.querySelector('[type="submit"]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const language = lang();
    const values = Object.fromEntries(new FormData(form));
    const first = showFormErrors(form, EDIT_FIELDS, validateClassEdit(values), language);
    if (first) {
      form.elements[first].focus();
      return;
    }
    const klass = selectedClass();
    const changes = {
      name: values.className.trim(),
      requiredHours: parseNumber(values.requiredHours),
      description: values.description.trim(),
    };
    submit.disabled = true;
    const errors = await saveClass(klass.id, changes);
    submit.disabled = false;
    const firstError = showFormErrors(form, EDIT_FIELDS, errors, language);
    if (firstError) {
      form.elements[firstError].focus();
      return;
    }
    Object.assign(klass, changes);
    dialog.close();
    render(language);
    flashStatus(document.querySelector('[data-class-status]'), t('tch.classSaved', language));
    document.querySelector('[data-edit-class]').focus();
  });
}

// ---------- Klasės trynimas (tik mokyklos erdvėje) ----------

function setupDeleteClass() {
  const button = document.querySelector('[data-delete-class]');
  if (!button) return; // mokytojo erdvėje šio mygtuko nėra
  button.addEventListener('click', () => {
    const klass = selectedClass();
    if (!klass) return;
    askDeleteClass(button, klass, lang(), (ok) => {
      const status = document.querySelector('[data-class-status]');
      if (!ok) {
        flashStatus(status, t('tch.saveFailed', lang()), 8000);
      }
      // Klausimą „Ištrinti klasę?“ paslepiame bet kuriuo atveju.
      if (button.nextElementSibling?.classList.contains('sc-delete-ask')) {
        button.nextElementSibling.remove();
      }
      if (!ok) {
        button.focus();
        return;
      }
      classes = classes.filter((c) => c.id !== klass.id);
      selectedId = classes[0]?.id;
      render(lang());
      flashStatus(status, `${t('sch.classDeleted', lang())}: ${klass.name}`);
      loadSchoolClasses(lang());
      document.getElementById('klases').focus();
    });
  });
}

// ---------- Nauja mokyklos veikla ----------

/** Po sukūrimo: „Veikla sukurta: …“ ir nuoroda į mokyklos veiklų puslapį. */
function showCreated(activity) {
  const language = lang();
  const status = document.querySelector('[data-activity-status]');
  const link = el('a', '', t('tch.seeActivities', language));
  link.href = inSchool ? '/mokykla/veiklos' : '/mokytojas/veiklos';
  status.replaceChildren(`${t('tch.activityCreated', language)}: ${activity.title}. `, link);
}

// ---------- Viskas kartu ----------

function render(language) {
  document.title = t(inSchool ? 'sch.pageTitle' : 'tch.pageTitle', language);
  const klass = selectedClass();
  renderHead(language);
  document.getElementById('klases').hidden = !classesLoaded;
  // Mokyklos erdvėje – dar ir skiltis „Jūsų mokytojai“ (ji nepriklauso nuo pasirinktos klasės).
  if (inSchool) {
    renderSchoolClasses(language);
    renderSchoolTeachers(language);
  }
  renderClassCards(language);
  // Dar nėra nė vienos klasės: vietoj klasės suvestinės – kvietimas sukurti pirmą.
  // Mokyklos erdvėje tuščią sąrašą paaiškina „Visos klasės“ (schoolClasses.js).
  document.querySelector('[data-no-classes]').hidden = Boolean(klass) || inSchool;
  document.querySelector('[data-class-block]').hidden = !klass;
  if (!klass) return;
  renderClassHead(klass, language);
  renderStudents(klass, language);
  renderRequests(klass, language);
  renderPending(klass, language);
  renderExport(language);
  renderAnnouncements(klass, language);
  renderStudentHours(language);
}

document.querySelector('[data-copy]').addEventListener('click', copyCode);
document.querySelector('[data-export]').addEventListener('click', downloadClassExcel);
document.querySelector('[data-export-word]').addEventListener('click', downloadClassWord);
setupTabs();
setupNewClass();
setupQr();
setupDialog(document.getElementById('mokinio-valandos'));
setupEditClass();
setupDeleteClass();
setupAnnouncements();
// Veiklos lange – ir kitų mokyklos mokytojų klasės (jas atsiunčia serveris). Kol neatsiuntė – savos.
let activityClasses = null;
let canSchoolWide = false; // ar galima skirti veiklą visai mokyklai (jungiklis lange)
fetchSchoolActivities().then((result) => {
  activityClasses = result.classes ?? null;
  canSchoolWide = result.canSchoolWide === true;
});
setupActivityDialog({
  getClasses: () => activityClasses ?? classes,
  getLanguage: lang,
  getCanSchoolWide: () => canSchoolWide,
  onCreated: (activity) => showCreated(activity),
});
setupPage({ page: 'klases', render });
// Tikros klasės iš duomenų bazės. Jei migracija dar nepaleista – tik šioje naršyklėje sukurtos.
fetchTeacherClasses().then(async (result) => {
  classesLoaded = true;
  if (!result.ready) {
    classes = localClasses();
    selectedId = classes[0]?.id;
    render(lang());
    return;
  }
  fromDatabase = true;
  // Užrašas „Tai pavyzdys…“ nebereikalingas: klasės tikros.
  document.querySelector('[data-demo-note]').hidden = true;
  classes = result.classes;
  // Tikrų klasių skelbimai. Kol nepaleista migracija 014 – sąrašas tuščias, o paskelbti nepavyks.
  announcements = (await fetchAnnouncements('/api/mokytojas/skelbimai.php')) ?? [];
  selectedId = classes[0]?.id;
  render(lang());
});
// Mokyklos erdvėje – mokytojai, nurodę šią mokyklą, ir patvirtintų mokytojų klasės.
// Ir „Visos klasės“ kortelės: paspaudus mokyklos pačios klasę, ji pasirenkama ir parodoma žemiau.
if (inSchool) {
  setupTeacherInvite();
  loadSchoolTeachers();
  loadSchoolClasses(lang(), (id) => {
    if (!classes.some((c) => c.id === id)) return;
    selectClass(id);
    document.querySelector('[data-class-block]').scrollIntoView({ behavior: 'smooth' });
  });
}
getCurrentUser().then((user) => {
  showSchoolApproval(user);
  if (!user?.schoolName) return;
  schoolName = user.schoolName;
  schoolSeesClasses = !inSchool && user.schoolConfirmed === true;
  render(lang());
});
