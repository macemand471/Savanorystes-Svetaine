// Registracijos puslapis: rolės pasirinkimas (mokinys, mokytojas, organizacija, mokykla),
// kortelė „Ką gausi“, formos patikrinimas ir siuntimas į /api/registracija.php.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { el, icon, setupPage, showFormErrors } from './layout.js';
import { setupPasswordField, shake } from './password-field.js';
import { REGISTER_ROLES, roleFields, validateRegistration } from './validate.js';

// Rolė – radio grupė, jos klaidą rodome atskirai (žr. showErrors).
const FIELDS = ['firstName', 'lastName', 'placeName', 'code', 'email', 'password', 'agree'];
const PERK_COUNT = 3;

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
  renderPerks(lang);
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

/** Tamsi kortelė „Ką gausi“: trys punktai pasirinktai rolei (arba kvietimas pasirinkti). */
function renderPerks(lang) {
  const title = document.querySelector('[data-perks-title]');
  const list = document.querySelector('[data-perks]');
  if (!selectedRole) {
    title.textContent = t('register.perksEmpty', lang);
    list.replaceChildren();
    return;
  }
  title.textContent = t(`register.role.${selectedRole}`, lang);
  const items = [];
  for (let n = 1; n <= PERK_COUNT; n++) {
    const item = el('li', 'r-perk');
    item.style.setProperty('--i', String(n));
    item.append(
      icon('check', 'r-perk-icon'),
      el('span', '', t(`register.perk.${selectedRole}.${n}`, lang)),
    );
    items.push(item);
  }
  list.replaceChildren(...items);
}

// ---------- Siuntimas ----------

/** Formos reikšmės vienu objektu (sutikimas – true/false). */
function formValues() {
  const values = Object.fromEntries(new FormData(form));
  values.role = selectedRole;
  values.agree = form.elements.agree.checked;
  return values;
}

/** Parodo klaidas prie laukų ir rolių. Grąžina pirmo klaidingo lauko vardą. */
function showErrors(errors, lang) {
  form.querySelector('[data-error="role"]').textContent = errors.role ? t(errors.role, lang) : '';
  const firstField = showFormErrors(form, FIELDS, errors, lang);
  return errors.role ? 'role' : firstField;
}

function focusField(name) {
  if (name === 'role') form.querySelector('input[name=role]')?.focus();
  else form.elements[name]?.focus();
}

function showSuccess(lang) {
  document.querySelector('[data-success-text]').textContent = t(
    testMode ? 'register.doneTest' : 'register.done',
    lang,
  );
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
  renderPerks(lang);
  success.hidden = true;
  form.hidden = false;
  form.querySelector('input[name=role]')?.focus();
}

function setupForm() {
  const button = form.querySelector('button[type=submit]');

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
      if (data.ok) {
        testMode = data.test === true;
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
      button.disabled = false;
      button.classList.remove('is-loading');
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
  renderPerks(lang);
  if (!success.hidden)
    document.querySelector('[data-success-text]').textContent = t(
      testMode ? 'register.doneTest' : 'register.done',
      lang,
    );
  // Jei forma rodė klaidas, išverčiame jas į naują kalbą.
  if (
    form.querySelector('[aria-invalid=true]') ||
    form.querySelector('[data-error="role"]').textContent
  )
    showErrors(validateRegistration(formValues()), lang);
}

setupPage({ page: 'registracija', render });
setupPasswordField(form);
setupForm();
showTestNote();
