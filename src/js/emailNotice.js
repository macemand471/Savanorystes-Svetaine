// Pranešimas mokytojo, mokyklos ir organizacijos erdvės viršuje, kol nepatvirtintas el. paštas.
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';

/** Ar rodyti pranešimą. null ar nėra – patvirtinti nereikia (mokinys, admin arba nepaleista migracija 021). */
export function needsEmailNotice(user) {
  return user?.emailVerified === false;
}

/** Elementas su i18n raktu: verčiamas iškart ir pakeitus kalbą (applyTranslations). */
function translated(tag, className, key) {
  const node = document.createElement(tag);
  node.className = className;
  node.dataset.i18n = key;
  node.textContent = t(key, getLang());
  return node;
}

/** Įdeda pranešimą su mygtuku „Siųsti laišką dar kartą“ į <main> pradžią. */
export function showEmailNotice(user, main = document.querySelector('main')) {
  if (!needsEmailNotice(user) || !main) return;
  const box = document.createElement('div');
  box.className = 'h-wrap p-email-notice';
  const status = document.createElement('p');
  status.className = 'p-small';
  status.setAttribute('role', 'status');
  const button = translated('button', 'h-btn h-btn-green h-btn-small', 'verify.resend');
  button.type = 'button';
  button.addEventListener('click', async () => {
    button.disabled = true;
    let key = 'verify.failed';
    try {
      const { data } = await postJson('/api/el-pastas.php', { action: 'send' });
      key = data.ok ? 'verify.sent' : (data.error ?? key);
    } catch {
      // Tinklo klaida – lieka „Kažkas nepavyko“.
    }
    status.dataset.i18n = key;
    status.textContent = t(key, getLang());
    button.disabled = false;
  });
  box.append(translated('p', 'p-demo-note', 'verify.notice'), button, status);
  main.prepend(box);
}
