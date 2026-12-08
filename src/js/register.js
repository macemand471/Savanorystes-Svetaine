// Registracijos puslapis: rolės pasirinkimas (mokinys, mokytojas, organizacija, mokykla),
// formos patikrinimas ir siuntimas į /api/registracija.php.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import { getLang, t } from './i18n.js';
import { el, setupPage, showFormErrors } from './layout.js';
import { REGISTER_ROLES, roleFields, validateRegistration } from './validate.js';

// Rolė – radio grupė, jos klaidą rodome atskirai (žr. showErrors).
const FIELDS = ['firstName', 'lastName', 'placeName', 'code', 'email', 'password', 'agree'];

const form = document.querySelector('[data-register]');
const status = document.querySelector('[data-register-status]');
const failed = document.querySelector('[data-register-failed]');

/** Rolė iš adreso, pvz. /registracija?role=organization (nuorodoms iš kitų puslapių). */
function roleFromUrl() {
  const role = new URLSearchParams(window.location.search).get('role');
  return REGISTER_ROLES.includes(role) ? role : '';
}

let selectedRole = roleFromUrl();

/** Keturi rolių mygtukai – tikri radio laukai, todėl veikia ir su klaviatūra. */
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
      input.addEventListener('change', () => {
        selectedRole = role;
        updateRoleFields(getLang());
      });
      const text = el('span', 'r-role-text');
      text.append(
        el('span', 'r-role-name', t(`register.role.${role}`, lang)),
        el('span', 'r-role-hint', t(`register.role.${role}.hint`, lang)),
      );
      option.append(input, text);
      return option;
    }),
  );
}

/** Parodo tik tos rolės papildomus laukus. Paslėpti laukai išjungiami (disabled). */
function updateRoleFields(lang) {
  const needed = roleFields(selectedRole);
  const extra = document.querySelector('[data-role-extra]');
  extra.hidden = needed.length === 0;
  for (const name of ['placeName', 'code']) {
    const box = extra.querySelector(`[data-field="${name}"]`);
    const on = needed.includes(name);
    box.hidden = !on;
    form.elements[name].disabled = !on;
    form.elements[name].required = on;
  }
  if (needed.length) {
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
}

/** Formos reikšmės vienu objektu (sutikimas – true/false). */
function formValues() {
  const values = Object.fromEntries(new FormData(form));
  values.role = selectedRole;
  values.agree = form.elements.agree.checked;
  return values;
}

/** Gauna CSRF žetoną ir išsiunčia registraciją. Grąžina { status, data }. */
async function sendRegistration(values) {
  const tokenResponse = await fetch('/api/csrf.php', { credentials: 'same-origin' });
  if (!tokenResponse.ok) throw new Error('csrf');
  const { token } = await tokenResponse.json();
  const response = await fetch('/api/registracija.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(values),
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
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

function setupForm() {
  const button = form.querySelector('button[type=submit]');

  document.querySelector('[data-show-password]').addEventListener('change', (event) => {
    form.elements.password.type = event.target.checked ? 'text' : 'password';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const lang = getLang();
    status.textContent = '';
    failed.textContent = '';

    const values = formValues();
    const errors = validateRegistration(values);
    const first = showErrors(errors, lang);
    if (first) {
      focusField(first);
      return;
    }

    button.disabled = true;
    button.textContent = t('register.sending', lang);
    try {
      const { status: code, data } = await sendRegistration(values);
      if (data.ok) {
        status.textContent = t(data.test ? 'register.doneTest' : 'register.done', lang);
        form.reset();
        selectedRole = '';
        renderRoles(lang);
        updateRoleFields(lang);
      } else if (code === 422 && data.errors) {
        focusField(showErrors(data.errors, lang));
      } else {
        failed.textContent = t('register.failed', lang);
      }
    } catch {
      failed.textContent = t('register.failed', lang);
    } finally {
      button.disabled = false;
      button.textContent = t('register.submit', getLang());
    }
  });
}

/** Parodo užrašą apie bandomąjį režimą, jei serveris sako, kad jis įjungtas. */
async function showTestNote() {
  try {
    const response = await fetch('/api/busena.php');
    const data = await response.json();
    document.querySelector('[data-test-note]').hidden = data.test !== true;
  } catch {
    // Serveris nepasiekiamas – užrašo nerodome, klaida bus parodyta siunčiant formą.
  }
}

function render(lang) {
  document.title = t('register.pageTitle', lang);
  renderRoles(lang);
  updateRoleFields(lang);
  // Jei forma rodė klaidas, išverčiame jas į naują kalbą.
  if (
    form.querySelector('[aria-invalid=true]') ||
    form.querySelector('[data-error="role"]').textContent
  )
    showErrors(validateRegistration(formValues()), lang);
}

setupPage({ page: 'registracija', render });
setupForm();
showTestNote();
