// Mokyklos erdvė (mokykla/index.html): skiltis „Jūsų mokytojai“.
//
// Mokytojai, kurie registruodamiesi įrašė šios mokyklos pavadinimą, pirmiausia laukia patvirtinimo.
// Mokykla juos patvirtina arba atmeta. Tik patvirtintų mokytojų klases (mokinius ir jų valandas)
// mokykla mato peržiūrai (keisti jas gali pats mokytojas), o nereikalingą klasę mokykla gali ištrinti.
// Duomenys – iš /api/mokykla/mokytojai.php, sprendimas – /api/mokykla/mokytojas.php.
// Serveris pats tikrina, kad tai patvirtinta mokykla ir kad mokytojas tikrai jos.
import { t } from './i18n.js';
import { el, flashStatus, showFormErrors } from './layout.js';
import { postJson } from './auth.js';
import { studentStatus } from './progress.js';
import { deleteClassButton } from './classDelete.js';
import { loadSchoolClasses } from './schoolClasses.js';
import { waitingText } from './teacherClasses.js';
import { isEmail } from './validate.js';

// Čia pat mokykla pakviečia mokytoją el. laišku (/api/mokykla/pakviesti.php).

// Skilties būsena: 'loading', 'ready', 'needsMigration', 'notApproved' arba 'error'.
let state = 'loading';
let teachers = [];
let currentLanguage = 'lt';

/** Mokytojai, laukiantys patvirtinimo, ir jau patvirtinti – atskirai. */
export function splitTeachers(list) {
  return {
    waiting: list.filter((teacher) => teacher.status === 'waiting'),
    confirmed: list.filter((teacher) => teacher.status === 'confirmed'),
  };
}

/** Patvirtinto mokytojo suvestinė: kiek klasių, mokinių ir kiek jų jau įvykdė normą. */
export function teacherSummary(teacher) {
  let students = 0;
  let done = 0;
  for (const klass of teacher.classes) {
    students += klass.students.length;
    done += klass.students.filter((s) => s.hours >= klass.requiredHours).length;
  }
  return { classes: teacher.classes.length, students, done };
}

/** Atsakymas iš serverio -> skilties būsena (be tinklo, kad būtų lengva testuoti). */
export function stateFromResponse(status, data) {
  if (status === 200 && Array.isArray(data?.teachers)) return 'ready';
  if (status === 409) return 'needsMigration';
  if (status === 403 && data?.error === 'sch.notApproved') return 'notApproved';
  return 'error';
}

const number = (n, language) => n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
const fill = (text, values) =>
  Object.entries(values).reduce((out, [key, value]) => out.replace(`{${key}}`, value), text);

// ---------- Piešimas ----------

/**
 * Kortelė „Šiuo metu“ viršuje: kiek mokytojų laukia mokyklos patvirtinimo. Kol kraunama, skaičiaus
 * nerodome, o jei sąrašo gauti nepavyko (pvz., mokykla dar nepatvirtinta) – paslepiame visą kortelę.
 */
function renderWaitingCount(count, language) {
  const ready = state === 'ready';
  document.querySelector('[data-waiting-card]').hidden = !ready && state !== 'loading';
  document.querySelector('[data-waiting-count]').textContent = ready ? String(count) : '';
  document.querySelector('[data-waiting-text]').textContent = ready
    ? waitingText(count, language, 'sch.waiting')
    : '';
}

function renderWaiting(list, language) {
  const title = document.querySelector('[data-teachers-waiting-title]');
  const box = document.querySelector('[data-teachers-waiting]');
  title.hidden = list.length === 0;
  box.hidden = list.length === 0;
  box.replaceChildren(
    ...list.map((teacher) => {
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      who.append(el('strong', '', teacher.name), el('span', '', t('sch.teacherWaits', language)));
      // El. paštas padeda patikrinti, ar tai tikrai jūsų mokytojas (pvz. mokyklos pašto adresas).
      if (teacher.email) who.append(el('span', 't-pending-email', teacher.email));
      const actions = el('div', 'p-actions');
      const button = (className, key, action) => {
        const node = el('button', className, t(key, language));
        node.type = 'button';
        node.setAttribute('aria-label', `${t(key, language)}: ${teacher.name}`);
        node.addEventListener('click', () => decide(teacher, action), { once: true });
        return node;
      };
      actions.append(
        button('h-btn h-btn-green h-btn-small', 'sch.teacherConfirm', 'confirm'),
        button('h-btn h-btn-line h-btn-small', 'tch.decline', 'reject'),
      );
      row.append(who, actions);
      return row;
    }),
  );
}

/** Vienos klasės lentelė: mokinys, valandos iš normos ir būsena (tik peržiūrai). */
function classTable(klass, language) {
  const wrap = el('div', 't-table-wrap');
  // Į šią lentelę veda klasės kortelė skiltyje „Klasės“ (schoolClasses.js).
  wrap.id = `sc-class-${klass.id}`;
  wrap.tabIndex = -1;
  const table = el('table', 't-table');
  table.append(
    el(
      'caption',
      'sc-caption',
      `${klass.name} · ${t('sch.norm', language)} ${number(klass.requiredHours, language)} ${t('teachers.hoursShort', language)}`,
    ),
  );
  const head = el('tr');
  for (const key of ['teachers.student', 'teachers.hours', 'teachers.status']) {
    const th = el('th', '', t(key, language));
    th.scope = 'col';
    head.append(th);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  if (klass.students.length === 0) {
    const row = el('tr');
    const cell = el('td', 't-empty', t('sch.classEmpty', language));
    cell.colSpan = 3;
    row.append(cell);
    tbody.append(row);
  }
  for (const student of klass.students) {
    const status = studentStatus(student.hours, klass.requiredHours);
    const row = el('tr');
    const name = el('th', '', student.name);
    name.scope = 'row';
    const state = el('td');
    state.append(el('span', `p-badge p-badge-${status}`, t(`teachers.status.${status}`, language)));
    row.append(
      name,
      el(
        'td',
        '',
        `${number(student.hours, language)} / ${number(klass.requiredHours, language)} ${t('teachers.hoursShort', language)}`,
      ),
      state,
    );
    tbody.append(row);
  }
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

function renderConfirmed(list, language) {
  const box = document.querySelector('[data-teachers-list]');
  box.replaceChildren(
    ...list.map((teacher) => {
      const summary = teacherSummary(teacher);
      // <details>: paspaudus atsiveria mokytojo klasės. Veikia su klaviatūra be papildomo kodo.
      const details = el('details', 'sc-teacher');
      const head = el('summary', 'sc-teacher-head');
      head.append(
        el('strong', '', teacher.name),
        el('span', 'p-small', fill(t('sch.teacherSummary', language), summary)),
      );
      details.append(head);
      if (teacher.classes.length === 0) {
        details.append(el('p', 'p-small', t('sch.teacherNoClasses', language)));
      }
      for (const klass of teacher.classes) {
        details.append(
          classTable(klass, language),
          deleteClassButton(klass, language, classDeleted(klass)),
        );
      }
      const remove = el('button', 'm-edit-class', t('sch.teacherRemove', language));
      remove.type = 'button';
      remove.setAttribute('aria-label', `${t('sch.teacherRemove', language)}: ${teacher.name}`);
      remove.addEventListener('click', () => decide(teacher, 'reject'), { once: true });
      details.append(remove);
      return details;
    }),
  );
}

/** Po klasės trynimo: pranešimas ir sąrašas iš naujo. */
function classDeleted(klass) {
  return async (ok) => {
    const status = document.querySelector('[data-teachers-status]');
    const key = ok ? 'sch.classDeleted' : 'tch.saveFailed';
    flashStatus(
      status,
      `${t(key, currentLanguage)}${ok ? `: ${klass.name}` : ''}`,
      ok ? 4000 : 8000,
    );
    await Promise.all([loadSchoolTeachers(), loadSchoolClasses(currentLanguage)]);
    document.querySelector('#mokytojai h2')?.focus();
  };
}

/** Piešia visą skiltį pagal dabartinę būseną. Kviečiama ir pakeitus kalbą. */
export function renderSchoolTeachers(language) {
  currentLanguage = language;
  const section = document.getElementById('mokytojai');
  if (!section) return;
  const message = document.querySelector('[data-teachers-message]');
  const { waiting, confirmed } = splitTeachers(teachers);
  let messageKey = '';
  if (state === 'loading') messageKey = 'sch.teachersLoading';
  else if (state === 'needsMigration') messageKey = 'sch.teachersNeedsMigration';
  else if (state === 'notApproved') messageKey = 'sch.notApproved';
  else if (state === 'error') messageKey = 'sch.teachersError';
  else if (teachers.length === 0) messageKey = 'sch.teachersEmpty';
  message.textContent = messageKey ? t(messageKey, language) : '';
  message.hidden = !messageKey;
  // Kviesti gali tik patvirtinta mokykla, todėl formą rodome tik gavę sąrašą.
  document.querySelector('[data-invite]').hidden = state !== 'ready';
  renderWaitingCount(waiting.length, language);
  renderWaiting(state === 'ready' ? waiting : [], language);
  renderConfirmed(state === 'ready' ? confirmed : [], language);
}

// ---------- Duomenys ----------

/** Atsisiunčia mokytojus iš serverio ir perpiešia skiltį. */
export async function loadSchoolTeachers() {
  try {
    const response = await fetch('/api/mokykla/mokytojai.php', { credentials: 'same-origin' });
    const data = await response.json().catch(() => ({}));
    state = stateFromResponse(response.status, data);
    teachers = state === 'ready' ? data.teachers : [];
  } catch {
    state = 'error';
    teachers = [];
  }
  renderSchoolTeachers(currentLanguage);
}

/** Serverio atsakymas į kvietimą -> klaidos raktas prie el. pašto lauko arba '' (pavyko). */
export function inviteError(status, data) {
  if (status === 200) return '';
  return data?.errors?.email ?? 'sch.inviteFailed';
}

/** Kvietimo forma: išsiunčia laišką mokytojui. Klaidą rodo prie lauko, o įrašyto adreso neištrina. */
export function setupTeacherInvite() {
  const form = document.querySelector('[data-invite]');
  const button = form.querySelector('button[type=submit]');
  const status = form.querySelector('[data-invite-status]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    status.textContent = '';
    const email = form.elements.email.value.trim();
    let error = isEmail(email) ? '' : 'form.errorEmail';
    if (!error) {
      button.disabled = true; // kad paspaudus du kartus neišeitų du laiškai
      try {
        const result = await postJson('/api/mokykla/pakviesti.php', {
          email,
          lang: currentLanguage,
        });
        error = inviteError(result.status, result.data);
      } catch {
        error = 'sch.inviteFailed';
      }
      button.disabled = false;
    }
    showFormErrors(form, ['email'], error ? { email: error } : {}, currentLanguage);
    form.elements.email.focus();
    if (error) return;
    form.reset();
    flashStatus(status, fill(t('sch.inviteSent', currentLanguage), { email }), 8000);
  });
}

/** Patvirtina arba atmeta mokytoją, tada sąrašą atsisiunčia iš naujo. */
async function decide(teacher, action) {
  const status = document.querySelector('[data-teachers-status]');
  let ok = false;
  try {
    const result = await postJson('/api/mokykla/mokytojas.php', { action, teacherId: teacher.id });
    ok = result.status === 200;
  } catch {
    // Tinklo klaida – ok lieka false.
  }
  const key = !ok
    ? 'tch.saveFailed'
    : action === 'confirm'
      ? 'sch.teacherConfirmed'
      : 'sch.teacherRemoved';
  flashStatus(status, `${t(key, currentLanguage)}${ok ? `: ${teacher.name}` : ''}`);
  // Patvirtinus ar atmetus mokytoją keičiasi ir „Visos klasės“.
  await Promise.all([loadSchoolTeachers(), loadSchoolClasses(currentLanguage)]);
  document.querySelector('#mokytojai h2')?.focus();
}
