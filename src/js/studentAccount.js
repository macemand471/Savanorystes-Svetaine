// Mokinio profilio skiltis „Paskyra“ (mokinys/index.html): mokykla ir klasė, slaptažodis, paskyros trynimas.
// Kiekvienas veiksmas – savo lange. Serveris: public/api/mokinys/profilis.php, slaptazodis.php, trinti-paskyra.php.
import { askToLogin, postJson } from './auth.js';
import { renderGrades } from './grade-select.js';
import { getLang, t } from './i18n.js';
import { flashStatus, setupDialog, showFormErrors } from './layout.js';
import { setupPasswordField } from './password-field.js';
import { fetchSchoolNames, setupSchoolPicker } from './school-picker.js';
import { SAVED_ACTIVITIES_KEY, browserStorage } from './storage.js';
import { validateNewPassword, validateSchoolAndGrade } from './validate.js';

const required = (value) => (value ? undefined : 'login.errorPassword');

/** Slaptažodžio keitimo forma: reikia dabartinio, o naujas – pagal registracijos taisykles. */
export function validatePasswordChange(values) {
  const errors = validateNewPassword(values);
  const current = required(values.currentPassword);
  return current ? { ...errors, currentPassword: current } : errors;
}

/** Trynimo forma: reikia dabartinio slaptažodžio. */
export function validateDeletion({ password }) {
  const error = required(password);
  return error ? { password: error } : {};
}

/**
 * Lango forma: patikrina laukus, siunčia serveriui ir parodo klaidas prie laukų arba po jais.
 * onSuccess(data) kviečiamas, kai serveris atsakė „ok“. Uždarius langą, forma išvaloma (slaptažodis nelieka).
 */
function setupAccountForm(dialogId, { fields, path, validate, onSuccess }) {
  const dialog = document.getElementById(dialogId);
  const form = dialog.querySelector('form');
  const submit = form.querySelector('button[type=submit]');
  const failed = form.querySelector('[data-form-failed]');
  setupDialog(dialog);

  const showErrors = (errors) => {
    const first = showFormErrors(form, fields, errors, getLang());
    form.elements[first]?.focus();
    return Boolean(first);
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return; // dvigubas paspaudimas
    failed.textContent = '';
    const values = Object.fromEntries(fields.map((field) => [field, form.elements[field].value]));
    if (showErrors(validate(values))) return;
    submit.disabled = true;
    try {
      const { data } = await postJson(path, { ...values, lang: getLang() });
      if (askToLogin(data, '/mokinys')) return;
      if (data.ok) onSuccess(data, dialog);
      else if (!showErrors(data.errors ?? {}))
        failed.textContent = t(data.error ?? 'login.failed', getLang());
    } catch {
      failed.textContent = t('login.failed', getLang());
    } finally {
      submit.disabled = false;
    }
  });

  dialog.addEventListener('close', () => {
    form.reset();
    failed.textContent = '';
    showFormErrors(form, fields, {}, getLang());
  });
  return { dialog, form };
}

/** Trumpas pranešimas skiltyje „Paskyra“, kai langas jau užsidarė. */
function showSaved(key) {
  flashStatus(document.querySelector('[data-account-status]'), t(key, getLang()), 8000);
}

/** Mokykla ir klasė. Atidarius langą laukai užpildomi dabartiniais duomenimis. */
function setupSchoolAndGrade(getUser, onSaved) {
  const { form } = setupAccountForm('keisti-mokykla', {
    fields: ['placeName', 'grade'],
    path: '/api/mokinys/profilis.php',
    validate: validateSchoolAndGrade,
    onSuccess: ({ schoolName, grade }, dialog) => {
      onSaved({ schoolName, grade });
      dialog.close();
      showSaved('account.saved');
    },
  });
  let schoolNames = [];
  setupSchoolPicker(form.elements.placeName, {
    getNames: () => schoolNames,
    announce: (count) => t('register.schoolMatches', getLang()).replace('{n}', String(count)),
  });
  document.querySelector('[data-open="keisti-mokykla"]').addEventListener('click', async () => {
    const user = getUser();
    form.elements.placeName.value = user?.schoolName ?? '';
    form.elements.grade.value = String(user?.grade ?? '');
    form.elements.grade.dispatchEvent(new Event('change')); // atnaujina mūsų nupieštą sąrašą (select.js)
    if (schoolNames.length === 0) schoolNames = await fetchSchoolNames();
  });
}

function setupPasswordChange() {
  const { form } = setupAccountForm('keisti-slaptazodi', {
    fields: ['currentPassword', 'password'],
    path: '/api/mokinys/slaptazodis.php',
    validate: validatePasswordChange,
    onSuccess: (data, dialog) => {
      dialog.close();
      showSaved('account.passwordSaved');
    },
  });
  setupPasswordField(form);
}

/** Paskyros trynimas. Pavykus tame pačiame lange pasakome, kad ištrinta, o jį uždarius – pagrindinis puslapis. */
function setupDeletion() {
  const { form } = setupAccountForm('trinti-paskyra', {
    fields: ['password'],
    path: '/api/mokinys/trinti-paskyra.php',
    validate: validateDeletion,
    onSuccess: (data, dialog) => {
      browserStorage().removeItem(SAVED_ACTIVITIES_KEY);
      form.hidden = true;
      const done = dialog.querySelector('[data-deleted]');
      done.hidden = false;
      done.focus();
      dialog.addEventListener('close', () => globalThis.location.assign('/'));
    },
  });
}

/** getUser() – prisijungęs mokinys, onSaved({ schoolName, grade }) – išsaugojus mokyklą ir klasę. */
export function setupAccount({ getUser, onSaved }) {
  setupSchoolAndGrade(getUser, onSaved);
  setupPasswordChange();
  setupDeletion();
}

/** inClass – ar mokinys jau mokytojo klasėje: tada paaiškiname, kad ji nuo šių laukų nepasikeis. */
export function renderAccount(user, inClass, lang) {
  const grade = user?.grade ? t('register.gradeN', lang).replace('{n}', String(user.grade)) : '';
  document.querySelector('[data-account-school]').textContent = [user?.schoolName, grade]
    .filter(Boolean)
    .join(' · ');
  document.querySelector('[data-class-stays]').hidden = !inClass;
  renderGrades(document.querySelector('#keisti-mokykla select'), lang);
}
