// Antras prisijungimo žingsnis administratoriui: kodas iš laiško -> /api/prisijungti-kodas.php.
// Kodą išsiunčia serveris, kai slaptažodis teisingas. Čia tik sąsaja.
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { showFormErrors } from './layout.js';
import { setLoading, shake } from './password-field.js';
import { validateLoginCode } from './validate.js';

/**
 * @param {object} options
 * @param {HTMLFormElement} options.form kodo forma
 * @param {() => Promise<{status: number, data: object}>} options.resend dar kartą siunčia slaptažodį (naujam kodui)
 * @param {(user: object) => void} options.onLoggedIn kodas teisingas
 * @param {() => void} options.onBack paspausta „Grįžti“
 */
export function createCodeStep({ form, resend, onLoggedIn, onBack }) {
  const input = form.elements.code;
  const failed = form.querySelector('[data-form-failed]');
  const sent = form.querySelector('[data-code-sent]');
  const resendButton = form.querySelector('[data-code-resend]');
  // Rodomų tekstų raktai – kad pakeitus kalbą juos išverstume.
  let failedKey = '';
  let sentKey = '';
  let fieldErrors = {};

  function render(lang = getLang()) {
    failed.textContent = failedKey ? t(failedKey, lang) : '';
    sent.textContent = sentKey ? t(sentKey, lang) : '';
    showFormErrors(form, ['code'], fieldErrors, lang);
  }

  function show({ error = '', info = '', fields = {} } = {}) {
    failedKey = error;
    sentKey = info;
    fieldErrors = fields;
    render();
  }

  function rejectCode(messages) {
    show(messages);
    shake(form);
    input.select();
    input.focus();
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.querySelector('button[type=submit]').disabled) return;
    const errors = validateLoginCode({ code: input.value });
    if (errors.code) {
      rejectCode({ fields: errors });
      return;
    }
    show();
    setLoading(form, true);
    try {
      const { data } = await postJson('/api/prisijungti-kodas.php', { code: input.value });
      if (data.ok) {
        onLoggedIn(data.user);
        return; // mygtukas lieka išjungtas, kol atsidaro kitas puslapis
      }
      rejectCode({ error: data.errors ? '' : (data.error ?? 'login.failed'), fields: data.errors });
    } catch {
      show({ error: 'login.failed' });
    }
    setLoading(form, false);
  });

  resendButton.addEventListener('click', async () => {
    if (resendButton.disabled) return;
    resendButton.disabled = true;
    show();
    try {
      const { data } = await resend();
      if (data.ok) {
        input.value = '';
        show({ info: 'login.codeResent' });
        input.focus();
      } else {
        show({ error: data.error ?? 'login.failed' });
      }
    } catch {
      show({ error: 'login.failed' });
    }
    resendButton.disabled = false;
  });

  form.querySelector('[data-code-back]').addEventListener('click', () => {
    form.hidden = true;
    onBack();
  });

  return {
    render,
    open() {
      input.value = '';
      show();
      form.hidden = false;
      input.focus();
    },
  };
}
