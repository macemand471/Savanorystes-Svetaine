// Forma „Pranešk man“ veiklų puslapyje: išsaugo el. paštą, o serveris išsiunčia patvirtinimo nuorodą.
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { showFormErrors } from './layout.js';
import { setLoading } from './password-field.js';
import { validateEmailOnly } from './validate.js';

const FIELDS = ['email', 'ageOk'];

/** Klaidos (i18n raktai). Tos pačios taisyklės serveryje – public/api/pranesimai.php. */
export function validateNotify({ email, ageOk } = {}) {
  const errors = validateEmailOnly({ email });
  if (ageOk !== true) errors.ageOk = 'acts.errorAge';
  return errors;
}

/** Atsakymo tekstas po siuntimo. */
export function notifyResultKey({ status, data }) {
  if (data.ok === true) return 'acts.notifyDone';
  return status === 429 ? 'acts.notifyTooMany' : 'acts.notifyFailed';
}

export function setupNotify() {
  const form = document.querySelector('[data-notify]');
  const done = form.querySelector('[data-notify-status]');
  const failed = form.querySelector('[data-notify-failed]');
  let resultKey = '';
  let errors = {};

  // Kviečiama ir pakeitus kalbą, kad atsakymas bei klaidos būtų ta pačia kalba kaip puslapis.
  function render() {
    const text = resultKey ? t(resultKey, getLang()) : '';
    const ok = resultKey === 'acts.notifyDone';
    done.textContent = ok ? text : '';
    failed.textContent = ok ? '' : text;
    return showFormErrors(form, FIELDS, errors, getLang());
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = {
      email: form.elements.email.value.trim(),
      ageOk: form.elements.ageOk.checked,
    };
    resultKey = '';
    errors = validateNotify(input);
    const first = render();
    if (first) {
      form.elements[first].focus();
      return;
    }
    setLoading(form, true);
    try {
      const result = await postJson('/api/pranesimai.php', {
        action: 'subscribe',
        ...input,
        lang: getLang(),
      });
      errors = result.data.errors ?? {};
      if (Object.keys(errors).length === 0) resultKey = notifyResultKey(result);
    } catch {
      resultKey = 'acts.notifyFailed'; // tinklo klaida
    }
    setLoading(form, false);
    if (resultKey === 'acts.notifyDone') form.reset();
    render();
  });

  return render;
}
