// Slaptažodžio puslapis. Du režimai:
//  1. /slaptazodis – „Pamiršai slaptažodį?“: įrašai el. paštą, gauni nuorodą laišku;
//  2. /slaptazodis?token=... – nuoroda iš laiško: susikuri naują slaptažodį.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import '../styles/auth.css';
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { setupPage, showFormErrors } from './layout.js';
import { setLoading, setupPasswordField, shake } from './password-field.js';
import { validateEmailOnly, validateNewPassword } from './validate.js';

const requestForm = document.querySelector('[data-request]');
const newForm = document.querySelector('[data-new]');
const success = document.querySelector('[data-success]');

/** Žetonas iš nuorodos. Iš adreso juostos jį pašaliname, kad neliktų naršyklės istorijoje. */
function takeToken() {
  const token = new URLSearchParams(globalThis.location.search).get('token') ?? '';
  if (token) globalThis.history.replaceState(null, '', '/slaptazodis');
  return /^[0-9a-f]{64}$/.test(token) ? token : token ? 'bad' : '';
}

const token = takeToken();
const mode = token ? 'new' : 'request';
const form = mode === 'new' ? newForm : requestForm;
const failed = form.querySelector('[data-form-failed]');
let failedKey = '';
let done = false;

function showFailed(key, lang = getLang()) {
  failedKey = key;
  failed.textContent = key ? t(key, lang) : '';
  // Kai nuoroda netinka, iškart pasiūlome gauti naują.
  const askAgain = form.querySelector('[data-ask-again]');
  if (askAgain) askAgain.hidden = key !== 'reset.errorLink';
}

function values() {
  return mode === 'new'
    ? { token, password: form.elements.password.value }
    : { email: form.elements.email.value.trim(), lang: getLang() };
}

function validate(input) {
  return mode === 'new' ? validateNewPassword(input) : validateEmailOnly(input);
}

const FIELDS = mode === 'new' ? ['password'] : ['email'];
const API = mode === 'new' ? '/api/slaptazodis-naujas.php' : '/api/slaptazodis-pamirsau.php';

function setupForm() {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.querySelector('button[type=submit]').disabled) return;
    const lang = getLang();
    showFailed('');

    const input = values();
    const first = showFormErrors(form, FIELDS, validate(input), lang);
    if (first) {
      shake(form);
      form.elements[first].focus();
      return;
    }

    setLoading(form, true);
    try {
      const { status, data } = await postJson(API, input);
      if (data.ok) {
        done = true;
        showSuccess(lang);
      } else if (status === 422 && data.errors) {
        shake(form);
        form.elements[showFormErrors(form, FIELDS, data.errors, lang)]?.focus();
      } else {
        showFailed(data.error ?? 'login.failed', lang);
      }
    } catch {
      showFailed('login.failed', lang);
    }
    setLoading(form, false);
  });
}

function renderSuccess(lang) {
  const sent = mode === 'request';
  document.querySelector('[data-success-title]').textContent = t(
    sent ? 'reset.sentTitle' : 'reset.doneTitle',
    lang,
  );
  document.querySelector('[data-success-text]').textContent = t(
    sent ? 'reset.sent' : 'reset.done',
    lang,
  );
  document.querySelector('[data-success-link]').textContent = t(
    sent ? 'reset.backToLogin' : 'reset.toLogin',
    lang,
  );
}

function showSuccess(lang) {
  renderSuccess(lang);
  form.hidden = true;
  success.hidden = false;
  success.focus();
}

function render(lang) {
  document.title = t('reset.pageTitle', lang);
  document.querySelector('[data-title]').textContent = t(
    mode === 'new' ? 'reset.newTitle' : 'reset.requestTitle',
    lang,
  );
  document.querySelector('[data-lead]').textContent = t(
    mode === 'new' ? 'reset.newLead' : 'reset.requestLead',
    lang,
  );
  if (done) renderSuccess(lang);
  showFailed(failedKey, lang);
  if (form.querySelector('[aria-invalid=true]'))
    showFormErrors(form, FIELDS, validate(values()), lang);
}

form.hidden = false;
setupPage({ page: 'slaptazodis', render });
if (mode === 'new') setupPasswordField(form);
setupForm();
// Netinkama nuoroda (pvz., nukirpta kopijuojant) – iškart sakome, kad ji neveikia.
if (token === 'bad') showFailed('reset.errorLink');
