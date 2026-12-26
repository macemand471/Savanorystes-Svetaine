// Registracijos puslapis: rolės pasirinkimas (mokinys, mokytojas, organizacija, mokykla),
// formos patikrinimas ir siuntimas į /api/registracija.php.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import {
  afterRegisterPath,
  classCodeFromNext,
  invitedSchool,
  postJson,
  safeNextPath,
} from './auth.js';
import { getLang, t } from './i18n.js';
import { el, icon, setupPage, showFormErrors } from './layout.js';
import { setupPasswordField, shake } from './password-field.js';
import { setupSchoolPicker } from './school-picker.js';
import { activityFromNext } from './share.js';
import {
  REGISTER_ROLES,
  STUDENT_GRADES,
  birthYearOptions,
  roleFields,
  studentAgeGroup,
  validateRegistration,
} from './validate.js';

// Rolė ir amžius – radio grupės, jų klaidas rodome atskirai (žr. showErrors).
const FIELDS = [
  'firstName',
  'lastName',
  'placeName',
  'code',
  'grade',
  'birthYear',
  'parentEmail',
  'email',
  'password',
  'agree',
];
const RADIO_GROUPS = ['role', 'birthday'];

const form = document.querySelector('[data-register]');
const failed = document.querySelector('[data-register-failed]');
const success = document.querySelector('[data-success]');
let testMode = true;

/** Rolė iš adreso, pvz. /registracija?role=organization (nuorodoms iš kitų puslapių). */
function roleFromUrl() {
  const role = new URLSearchParams(window.location.search).get('role');
  return REGISTER_ROLES.includes(role) ? role : '';
}

let selectedRole = roleFromUrl();

// Mokinys, atėjęs per klasės QR kodą: po registracijos grįžta į /mokinys?kodas=..., kad kodas nepasimestų.
const next = new URLSearchParams(window.location.search).get('next');
const classCode = classCodeFromNext(next);
// Arba svečias, norėjęs užsirašyti į veiklą: po registracijos grįžta prie jos.
const activityId = activityFromNext(next);

/** Mokiniui – kur jis grįš užsiregistravęs: prie klasės (atėjo per QR) arba prie pasirinktos veiklos. */
function renderClassNote(lang) {
  const note = document.querySelector('[data-class-note]');
  note.hidden = (!classCode && !activityId) || selectedRole !== 'student';
  if (note.hidden) return;
  note.textContent = classCode
    ? t('register.classNote', lang).replace('{code}', classCode)
    : t('register.activityNote', lang);
}

/** „Jau turi paskyrą? Prisijunk“ – taip pat grąžina ten, iš kur atėjo. */
function setupLoginLink() {
  if (next) {
    document.querySelector('[data-to-login]').href =
      `/prisijungti?next=${encodeURIComponent(safeNextPath(next))}`;
  }
}

// ---------- Rolės ----------

/** Keturios rolių kortelės – tikri radio laukai, todėl veikia ir su klaviatūra. */
function renderRoles(lang) {
  const grid = document.querySelector('[data-roles]');
  grid.replaceChildren(
    ...REGISTER_ROLES.map((role) => {
      const option = el('label', 'r-role');
      const input = el('input');
      input.type = 'radio';
      input.name = 'role';
      input.value = role;
      input.checked = role === selectedRole;
      input.addEventListener('change', () => selectRole(role));
      const text = el('span', 'r-role-text');
      text.append(
        el('span', 'r-role-name', t(`register.role.${role}`, lang)),
        el('span', 'r-role-hint', t(`register.role.${role}.hint`, lang)),
      );
      option.append(input, icon(role, 'r-role-icon'), text);
      return option;
    }),
  );
}

function selectRole(role) {
  selectedRole = role;
  const lang = getLang();
  updateRoleFields(lang);
  renderClassNote(lang);
  // Jei rolės klaida buvo rodoma, ją paslepiame.
  form.querySelector('[data-error="role"]').textContent = '';
}

/** Parodo tik tos rolės papildomus laukus. Paslėpti laukai išjungiami (disabled). */
function updateRoleFields(lang) {
  const needed = roleFields(selectedRole);
  const extra = document.querySelector('[data-role-extra]');
  extra.hidden = needed.length === 0;
  for (const name of ['placeName', 'code']) {
    const on = needed.includes(name);
    extra.querySelector(`[data-field="${name}"]`).hidden = !on;
    form.elements[name].disabled = !on;
    form.elements[name].required = on;
  }
  updateStudentFields();
  if (needed.includes('placeName'))
    document.querySelector('[data-place-label]').textContent = t(
      `register.place.${selectedRole}`,
      lang,
    );
  if (needed.includes('code'))
    document.querySelector('[data-code-label]').textContent = t(
      `register.code.${selectedRole}`,
      lang,
    );
}

// ---------- Mokinio laukai ----------

const studentBox = document.querySelector('[data-student-extra]');
const thisYear = () => new Date().getFullYear();
const birthdayAnswer = () => form.querySelector('input[name=birthday]:checked')?.value ?? '';

/** Mokinio amžiaus grupė pagal pasirinktus gimimo metus: 'over14', 'under14', 'ask' arba ''. */
function ageGroup() {
  const year = form.elements.birthYear.value;
  return year ? studentAgeGroup(year, birthdayAnswer(), thisYear()) : '';
}

/**
 * Mokiniui rodome klasę ir gimimo metus. Jei tais metais sueina 14 – dar klausimą apie gimtadienį,
 * o jaunesniam nei 14 m. – tėvų el. pašto lauką.
 */
function updateStudentFields() {
  const student = selectedRole === 'student';
  studentBox.hidden = !student;
  form.elements.grade.disabled = !student;
  form.elements.birthYear.disabled = !student;
  const year = form.elements.birthYear.value;
  const askBirthday = student && year !== '' && thisYear() - Number(year) === 14;
  document.querySelector('[data-birthday-field]').hidden = !askBirthday;
  for (const radio of form.querySelectorAll('input[name=birthday]')) radio.disabled = !askBirthday;
  const parent = student && ageGroup() === 'under14';
  document.querySelector('[data-parent-field]').hidden = !parent;
  form.elements.parentEmail.disabled = !parent;
  form.elements.parentEmail.required = parent;
}

/** Gimimo metų sąrašas (jauniausi viršuje). Pasirinkti metai išlieka pakeitus kalbą. */
function renderBirthYears(lang) {
  const select = document.querySelector('[data-birth-year-select]');
  const value = select.value;
  const empty = el('option', '', t('register.birthYearChoose', lang));
  empty.value = '';
  select.replaceChildren(
    empty,
    ...birthYearOptions(thisYear()).map((year) => {
      const option = el('option', '', String(year));
      option.value = String(year);
      return option;
    }),
  );
  select.value = value;
}

/** Klasių sąrašas 5–12. Perpiešiamas pakeitus kalbą, pasirinkta klasė išlieka. */
function renderGrades(lang) {
  const select = document.querySelector('[data-grade-select]');
  const value = select.value;
  const empty = el('option', '', t('register.gradeChoose', lang));
  empty.value = '';
  select.replaceChildren(
    empty,
    ...STUDENT_GRADES.map((grade) => {
      const option = el('option', '', t('register.gradeN', lang).replace('{n}', String(grade)));
      option.value = String(grade);
      return option;
    }),
  );
  select.value = value;
}

function setupStudentFields() {
  form.elements.birthYear.addEventListener('change', updateStudentFields);
  for (const radio of form.querySelectorAll('input[name=birthday]')) {
    radio.addEventListener('change', () => {
      updateStudentFields();
      form.querySelector('[data-error="birthday"]').textContent = '';
    });
  }
}

// ---------- Mokyklos pasiūlymai ----------

// Registruotų (komandos patvirtintų) mokyklų pavadinimai. Kol neatsiųsti – tuščias sąrašas,
// tada mokinys tiesiog įrašo pavadinimą pats.
let schoolNames = [];

async function loadSchools() {
  try {
    const response = await fetch('/api/mokyklos.php');
    const data = await response.json();
    if (Array.isArray(data.schools)) schoolNames = data.schools;
  } catch {
    // Sąrašas nepasiekiamas – laukas veikia kaip paprastas teksto laukas.
  }
}

/** Mokiniui ir mokytojui rašant mokyklos pavadinimą rodome tinkamas mokyklas iš sąrašo. */
function setupSchoolField() {
  setupSchoolPicker(form.elements.placeName, {
    getNames: () => schoolNames,
    isActive: () => selectedRole === 'student' || selectedRole === 'teacher',
    announce: (count) => t('register.schoolMatches', getLang()).replace('{n}', String(count)),
  });
  // Mokytojas atėjo iš mokyklos kvietimo laiško: pavadinimas turi sutapti, kad mokykla jį matytų.
  form.elements.placeName.value = invitedSchool(globalThis.location.search);
  loadSchools();
}

// ---------- Siuntimas ----------

/** Formos reikšmės vienu objektu (sutikimas – true/false). */
function formValues() {
  const values = Object.fromEntries(new FormData(form));
  values.role = selectedRole;
  values.agree = form.elements.agree.checked;
  values.birthday = birthdayAnswer();
  values.lang = getLang(); // tėvų laiškas siunčiamas ta pačia kalba
  values.activityId = activityId; // el. pašto patvirtinimo laiško nuoroda grąžins prie veiklos
  return values;
}

/** Parodo klaidas prie laukų ir rolių. Grąžina pirmo klaidingo lauko vardą. */
function showErrors(errors, lang) {
  for (const group of RADIO_GROUPS)
    form.querySelector(`[data-error="${group}"]`).textContent = errors[group]
      ? t(errors[group], lang)
      : '';
  const firstField = showFormErrors(form, FIELDS, errors, lang);
  if (errors.role) return 'role';
  // Gimtadienio klausimas formoje yra po gimimo metais, bet prieš tėvų el. paštą ir kitus laukus.
  const before = ['firstName', 'lastName', 'placeName', 'grade', 'birthYear'];
  if (errors.birthday && !before.includes(firstField)) return 'birthday';
  return firstField;
}

function focusField(name) {
  if (RADIO_GROUPS.includes(name)) form.querySelector(`input[name=${name}]`)?.focus();
  else form.elements[name]?.focus();
}

// Kurį pranešimą rodyti po registracijos. Tikra registracija iškart nukreipia į erdvę,
// todėl pranešimas matomas tik bandomajame režime.
let successKey = 'register.done';

function showSuccess(lang) {
  document.querySelector('[data-success-text]').textContent = t(successKey, lang);
  form.hidden = true;
  success.hidden = false;
  success.focus();
}

function resetForm() {
  form.reset();
  selectedRole = '';
  document.querySelector('[data-meter]').dataset.level = '0';
  const lang = getLang();
  renderRoles(lang);
  updateRoleFields(lang);
  renderClassNote(lang);
  success.hidden = true;
  form.hidden = false;
  form.querySelector('input[name=role]')?.focus();
}

function setupForm() {
  const button = form.querySelector('button[type=submit]');
  let leaving = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const lang = getLang();
    failed.textContent = '';

    const values = formValues();
    const first = showErrors(validateRegistration(values), lang);
    if (first) {
      shake(form);
      focusField(first);
      return;
    }

    button.disabled = true;
    button.classList.add('is-loading');
    try {
      const { status, data } = await postJson('/api/registracija.php', values);
      if (data.ok && data.loggedIn) {
        // Paskyra sukurta ir jau prijungta – iškart į savo erdvę (mokinys – į profilį).
        leaving = true;
        globalThis.location.assign(afterRegisterPath(values.role, next));
        return;
      }
      if (data.ok) {
        testMode = data.test === true;
        successKey = testMode ? 'register.doneTest' : 'register.done';
        showSuccess(lang);
      } else if (status === 422 && data.errors) {
        shake(form);
        focusField(showErrors(data.errors, lang));
      } else if (status === 429) {
        // Iš šio interneto ryšio per valandą jau per daug registracijų.
        failed.textContent = t('register.errorTooMany', lang);
      } else {
        failed.textContent = t('register.failed', lang);
      }
    } catch {
      failed.textContent = t('register.failed', lang);
    } finally {
      // Kol naršyklė atidaro kitą puslapį, mygtukas lieka išjungtas (kad nesiųstų antrą kartą).
      if (!leaving) {
        button.disabled = false;
        button.classList.remove('is-loading');
      }
    }
  });

  document.querySelector('[data-again]').addEventListener('click', resetForm);
}

/** Parodo užrašą apie bandomąjį režimą, jei serveris sako, kad jis įjungtas. */
async function showTestNote() {
  try {
    const response = await fetch('/api/busena.php');
    const data = await response.json();
    testMode = data.test === true;
    document.querySelector('[data-test-note]').hidden = !testMode;
  } catch {
    // Serveris nepasiekiamas – užrašo nerodome, klaida bus parodyta siunčiant formą.
  }
}

function render(lang) {
  document.title = t('register.pageTitle', lang);
  renderRoles(lang);
  updateRoleFields(lang);
  renderClassNote(lang);
  renderGrades(lang);
  renderBirthYears(lang);
  if (!success.hidden)
    document.querySelector('[data-success-text]').textContent = t(successKey, lang);
  // Jei forma rodė klaidas, išverčiame jas į naują kalbą.
  if (
    form.querySelector('[aria-invalid=true]') ||
    RADIO_GROUPS.some((group) => form.querySelector(`[data-error="${group}"]`).textContent)
  )
    showErrors(validateRegistration(formValues()), lang);
}

setupPage({ page: 'registracija', render });
setupPasswordField(form);
setupStudentFields();
setupSchoolField();
setupForm();
setupLoginLink();
showTestNote();
