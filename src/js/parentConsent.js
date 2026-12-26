// Tėvų sutikimo puslapis (/tevu-sutikimas?token=...). Nuorodą tėvai gauna laišku, kai jaunesnis
// nei 14 m. vaikas susikuria paskyrą. Čia jie mato, kokius duomenis saugome, ir paspaudžia
// „Sutinku“ (vaikas galės užsirašyti į veiklas, kai jį į klasę priims mokytojas) arba „Nesutinku“ (paskyra ištrinama).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import '../styles/auth.css';
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { setupPage } from './layout.js';
import { setLoading } from './password-field.js';

const form = document.querySelector('[data-consent-form]');
const result = document.querySelector('[data-result]');
const failed = form.querySelector('[data-form-failed]');

/** Žetonas iš nuorodos. Iš adreso juostos jį pašaliname, kad neliktų naršyklės istorijoje. */
function takeToken() {
  const token = new URLSearchParams(globalThis.location.search).get('token') ?? '';
  if (token) globalThis.history.replaceState(null, '', '/tevu-sutikimas');
  return /^[0-9a-f]{64}$/.test(token) ? token : '';
}

const token = takeToken();
// Puslapio būsena: 'loading', 'ask' (rodomas klausimas), 'invalid', 'yes' arba 'no' (atsakyta).
let view = 'loading';
let childName = '';
let failedKey = '';

function render(lang) {
  document.title = t('consent.pageTitle', lang);
  const title = document.querySelector('[data-title]');
  const lead = document.querySelector('[data-lead]');
  form.hidden = view !== 'ask';
  result.hidden = !['invalid', 'yes', 'no'].includes(view);

  if (view === 'loading' || view === 'ask') {
    title.textContent = t('consent.title', lang);
    lead.textContent = childName ? t('consent.lead', lang).replace('{name}', childName) : '';
  } else {
    title.textContent = t('consent.title', lang);
    lead.textContent = '';
    document.querySelector('[data-result-title]').textContent = t(`consent.${view}Title`, lang);
    document.querySelector('[data-result-text]').textContent = t(`consent.${view}Text`, lang);
  }
  failed.textContent = failedKey ? t(failedKey, lang) : '';
}

function show(next) {
  view = next;
  render(getLang());
  if (!result.hidden) result.focus();
}

/** Patikrina nuorodą ir sužino vaiko vardą. */
async function load() {
  if (!token) return show('invalid');
  try {
    const response = await fetch(`/api/tevu-sutikimas.php?token=${token}`, {
      credentials: 'same-origin',
    });
    const data = await response.json();
    if (!data.ok) return show('invalid');
    childName = data.firstName;
    show('ask');
  } catch {
    failedKey = 'register.failed';
    show('ask');
  }
}

function setupForm() {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    // Kuris mygtukas paspaustas: „Sutinku“ (yes) ar „Nesutinku“ (no).
    const answer = event.submitter?.value === 'no' ? 'no' : 'yes';
    failedKey = '';
    setLoading(form, true);
    try {
      const { status, data } = await postJson('/api/tevu-sutikimas.php', { token, answer });
      if (data.ok) return show(answer);
      if (status === 404) return show('invalid');
      failedKey = 'register.failed';
    } catch {
      failedKey = 'register.failed';
    } finally {
      setLoading(form, false);
    }
    render(getLang());
  });
}

setupPage({ page: 'tevu-sutikimas', render });
setupForm();
load();
