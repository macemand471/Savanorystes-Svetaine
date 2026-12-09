// „Užduoti klausimą“ langas: el. paštas ir žinutė siunčiami į /api/klausimas.php.
// Lango HTML yra kiekviename puslapyje (<dialog id="klausimas">), čia – jo veikimas.
import { getLang, t } from './i18n.js';
import { openDialog, setupDialog, showFormErrors } from './layout.js';
import { validateContact } from './contact.js';

const FIELDS = ['email', 'message'];

/** Gauna CSRF žetoną ir išsiunčia klausimą į serverį. Grąžina HTTP būseną. */
async function sendQuestion(values) {
  const tokenResponse = await fetch('/api/csrf.php', { credentials: 'same-origin' });
  if (!tokenResponse.ok) throw new Error('csrf');
  const { token } = await tokenResponse.json();
  const response = await fetch('/api/klausimas.php', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    body: JSON.stringify(values),
  });
  return response.status;
}

/**
 * Paruošia langą ir grąžina funkciją, kuri jį atidaro.
 * `formal: true` – kreipiamės „jūs“ (mokykloms, mokytojams, organizacijoms): raktai su „You“ gale.
 */
export function setupAsk({ formal = false } = {}) {
  const dialog = document.getElementById('klausimas');
  const form = dialog.querySelector('[data-ask]');
  const status = form.querySelector('[data-ask-status]');
  const key = (name) => (formal ? `${name}You` : name);
  setupDialog(dialog);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const lang = getLang();
    const values = {
      email: form.elements.email.value.trim(),
      message: form.elements.message.value.trim(),
    };
    const errors = Object.fromEntries(
      Object.entries(validateContact(values)).map(([field, name]) => [field, key(name)]),
    );
    const first = showFormErrors(form, FIELDS, errors, lang);
    if (first) {
      form.elements[first].focus();
      return;
    }

    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    status.textContent = t('ask.sending', lang);
    let code = 0;
    try {
      code = await sendQuestion(values);
    } catch {
      // Serveris nepasiekiamas – parodysime bendrą klaidą.
    }
    submit.disabled = false;
    if (code === 200) {
      form.reset();
      status.textContent = t(key('ask.sent'), lang);
    } else {
      status.textContent = t(key(code === 429 ? 'ask.tooMany' : 'ask.failed'), lang);
    }
  });

  return () => {
    status.textContent = '';
    openDialog(dialog);
  };
}
