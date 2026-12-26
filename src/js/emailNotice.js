// Kol nepatvirtintas el. paštas: pranešimas erdvės viršuje, o naujam mokiniui – vietoj visos erdvės.
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';

// Tekstai, kuriuos mokiniui rašome atskirai („tu“, ne „jūs“).
const STUDENT_KEYS = ['done', 'invalid', 'otherAccount', 'failed', 'notice', 'sent', 'tooMany'];

/** Teksto raktas pagal rolę: mokiniui, pvz., „verify.sent.student“, kitiems – „verify.sent“. */
export function verifyKey(key, user) {
  const hasStudentText = STUDENT_KEYS.includes(key.replace('verify.', ''));
  return user?.role === 'student' && hasStudentText ? `${key}.student` : key;
}

/** Ar rodyti pranešimą. null ar nėra – patvirtinti nereikia (admin arba nepaleista migracija 021). */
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

/** Mygtukas „Siųsti laišką dar kartą“ ir vieta atsakymui. */
function resendControls(user) {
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
    status.dataset.i18n = verifyKey(key, user);
    status.textContent = t(status.dataset.i18n, getLang());
    button.disabled = false;
  });
  return { button, status };
}

/** Įdeda pranešimą su mygtuku „Siųsti laišką dar kartą“ į <main> pradžią. */
export function showEmailNotice(user, main = document.querySelector('main')) {
  if (!needsEmailNotice(user) || !main) return;
  const box = document.createElement('div');
  box.className = 'h-wrap p-email-notice';
  const { button, status } = resendControls(user);
  box.append(translated('p', 'p-demo-note', verifyKey('verify.notice', user)), button, status);
  main.prepend(box);
}

/**
 * Naujam mokiniui vietoj erdvės rodo tik prašymą patvirtinti el. paštą. Tikrasis <main> lieka paslėptas,
 * nes puslapio skriptai jame vis tiek ieško savo elementų. Duomenis saugo serveris (require_verified_student()).
 */
export function showEmailBlock(user, main = document.querySelector('main')) {
  const block = document.createElement('main');
  block.id = main.id; // nuoroda „Pereiti prie turinio“ veda čia
  main.removeAttribute('id');
  const section = document.createElement('section');
  section.className = 'h-wrap p-hero';
  const panel = document.createElement('div');
  panel.className = 'p-panel p-email-block';
  const { button, status } = resendControls(user);
  const recheck = translated('button', 'h-btn h-btn-line h-btn-small', 'verify.recheck');
  recheck.type = 'button';
  recheck.addEventListener('click', () => globalThis.location.reload());
  const actions = document.createElement('div');
  actions.className = 'p-actions';
  actions.append(button, recheck);
  panel.append(
    translated('h1', 'p-card-title', 'verify.blockTitle'),
    translated('p', '', 'verify.blockText'),
    actions,
    status,
    translated('p', 'p-small', 'verify.blockHint'),
  );
  section.append(panel);
  block.append(section);
  main.after(block);
}
