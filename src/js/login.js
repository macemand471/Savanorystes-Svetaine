// Prisijungimo puslapis: el. paštas ir slaptažodis -> /api/prisijungti.php.
// Pavykus grįžtame ten, iš kur atėjome (?next=/kelias), arba į pradžią.
// Administratorius dar įveda kodą iš laiško (loginCode.js).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import '../styles/auth.css';
import {
  classCodeFromNext,
  homeFor,
  logOut,
  postJson,
  registerHref,
  safeNextPath,
} from './auth.js';
import { getLang, t } from './i18n.js';
import { getCurrentUser, setupPage, showFormErrors } from './layout.js';
import { createCodeStep } from './loginCode.js';
import { setLoading, setupPasswordField, shake } from './password-field.js';
import { validateLogin } from './validate.js';

const FIELDS = ['email', 'password'];
// Kur grįžti po prisijungimo (pvz. /mokinys?kodas=K7B4QX, kai mokinys nuskaitė klasės QR kodą).
const next = new URLSearchParams(globalThis.location.search).get('next');
const classCode = classCodeFromNext(next);

const form = document.querySelector('[data-login]');
const failed = form.querySelector('[data-form-failed]');
const already = document.querySelector('[data-already]');
let failedKey = ''; // paskutinės bendros klaidos raktas (kad galėtume išversti pakeitus kalbą)

function formValues() {
  return { email: form.elements.email.value.trim(), password: form.elements.password.value };
}

function showFailed(key, lang = getLang()) {
  failedKey = key;
  failed.textContent = key ? t(key, lang) : '';
}

/** Prisijungus atidaro puslapį, iš kurio atėjome, arba vartotojo erdvę. */
function openHome(user) {
  globalThis.location.assign(next ? safeNextPath(next) : homeFor(user));
}

/** Siunčia el. paštą ir slaptažodį. Kalba – kad administratorius kodą gautų ta kalba, kuria mato puslapį. */
function sendLogin() {
  return postJson('/api/prisijungti.php', { ...formValues(), lang: getLang() });
}

const codeStep = createCodeStep({
  form: document.querySelector('[data-login-code]'),
  resend: sendLogin,
  onLoggedIn: openHome,
  onBack: () => {
    form.elements.password.value = '';
    form.hidden = false;
    form.elements.password.focus();
  },
});

function setupForm() {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.querySelector('button[type=submit]').disabled) return;
    const lang = getLang();
    showFailed('');

    const values = formValues();
    const first = showFormErrors(form, FIELDS, validateLogin(values), lang);
    if (first) {
      shake(form);
      form.elements[first].focus();
      return;
    }

    setLoading(form, true);
    try {
      const { status, data } = await sendLogin();
      if (data.ok && data.codeRequired) {
        setLoading(form, false);
        form.hidden = true;
        codeStep.open();
        return;
      }
      if (data.ok) {
        openHome(data.user);
        return; // mygtukas lieka išjungtas, kol atsidaro kitas puslapis
      }
      if (status === 422 && data.errors) {
        shake(form);
        form.elements[showFormErrors(form, FIELDS, data.errors, lang)]?.focus();
      } else {
        // 401 – neteisingi duomenys, 429 – per daug bandymų. Slaptažodį išvalome.
        showFailed(data.error ?? 'login.failed', lang);
        if (status === 401) {
          shake(form);
          form.elements.password.value = '';
          form.elements.password.focus();
        }
      }
    } catch {
      showFailed('login.failed', lang);
    }
    setLoading(form, false);
  });
}

/** Jei šioje naršyklėje jau prisijungta, vietoj formos rodome vardą ir „Atsijungti“. */
async function showAlreadyLoggedIn() {
  const user = await getCurrentUser();
  if (!user) return;
  document.querySelector('[data-already-name]').textContent = `${user.firstName} ${user.lastName}`;
  form.hidden = true;
  already.hidden = false;
  const button = already.querySelector('[data-logout]');
  button.addEventListener('click', async () => {
    if (button.disabled) return;
    button.disabled = true;
    if (await logOut()) globalThis.location.reload();
    else button.disabled = false;
  });
}

/** Bandomajame režime paaiškiname, kodėl ką tik užsiregistravus prisijungti nepavyks. */
async function showTestNote() {
  try {
    const data = await (await fetch('/api/busena.php')).json();
    document.querySelector('[data-test-note]').hidden = data.test !== true;
  } catch {
    // Serveris nepasiekiamas – užrašo nerodome.
  }
}

/**
 * Atėjus per klasės QR kodą: užrašas, kad kodas neprapuls, ir „Registruokis“ nuoroda,
 * kuri perduoda tą patį kodą registracijai (po jos mokinys iškart grįžta prie klasės).
 */
function renderClassNote(lang) {
  document.querySelector('[data-login] a[href^="/registracija"]').href = registerHref(next);
  const note = document.querySelector('[data-class-note]');
  note.hidden = !classCode;
  if (classCode) note.textContent = t('login.classNote', lang).replace('{code}', classCode);
}

function render(lang) {
  document.title = t('login.pageTitle', lang);
  renderClassNote(lang);
  showFailed(failedKey, lang);
  codeStep.render(lang);
  if (form.querySelector('[aria-invalid=true]'))
    showFormErrors(form, FIELDS, validateLogin(formValues()), lang);
}

setupPage({ page: 'prisijungti', render });
setupPasswordField(form);
setupForm();
showAlreadyLoggedIn();
showTestNote();
