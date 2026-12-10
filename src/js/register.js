// Registracijos puslapis: rolės pasirinkimas (mokinys, mokytojas, organizacija, mokykla),
// formos patikrinimas ir siuntimas į /api/registracija.php.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import { homeFor, postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { el, icon, setupPage, showFormErrors } from './layout.js';
import { setupPasswordField, shake } from './password-field.js';
import { REGISTER_ROLES, STUDENT_GRADES, roleFields, validateRegistration } from './validate.js';

// Rolė ir amžius – radio grupės, jų klaidas rodome atskirai (žr. showErrors).
const FIELDS = [
  'firstName',
  'lastName',
  'placeName',
  'code',
  'grade',
  'parentEmail',
  'email',
  'password',
  'agree',
];
const RADIO_GROUPS = ['role', 'age'];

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
const isUnder14 = () => form.querySelector('input[name=age]:checked')?.value === 'under14';

/** Mokiniui rodome klasę ir amžių, o jaunesniam nei 14 m. – ir tėvų el. paštą. */
function updateStudentFields() {
  const student = selectedRole === 'student';
  studentBox.hidden = !student;
  form.elements.grade.disabled = !student;
  for (const radio of form.querySelectorAll('input[name=age]')) radio.disabled = !student;
  const parent = student && isUnder14();
  document.querySelector('[data-parent-field]').hidden = !parent;
  form.elements.parentEmail.disabled = !parent;
  form.elements.parentEmail.required = parent;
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
  for (const radio of form.querySelectorAll('input[name=age]')) {
    radio.addEventListener('change', () => {
      updateStudentFields();
      form.querySelector('[data-error="age"]').textContent = '';
    });
  }
}

// ---------- Siuntimas ----------

/** Formos reikšmės vienu objektu (sutikimas – true/false). */
function formValues() {
  const values = Object.fromEntries(new FormData(form));
  values.role = selectedRole;
  values.agree = form.elements.agree.checked;
  values.age = form.querySelector('input[name=age]:checked')?.value ?? '';
  values.lang = getLang(); // tėvų laiškas siunčiamas ta pačia kalba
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
  // Amžius formoje yra po klase, bet prieš tėvų el. paštą ir kitus laukus.
  if (errors.age && !['firstName', 'lastName', 'placeName', 'grade'].includes(firstField))
    return 'age';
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
        globalThis.location.assign(homeFor({ role: values.role }));
        return;
      }
      if (data.ok) {
        testMode = data.test === true;
        successKey = testMode ? 'register.doneTest' : 'register.done';
        showSuccess(lang);
      } else if (status === 422 && data.errors) {
        shake(form);
        focusField(showErrors(data.errors, lang));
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
  renderGrades(lang);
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
setupForm();
showTestNote();
