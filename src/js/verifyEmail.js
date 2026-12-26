// El. pašto patvirtinimo puslapis (/el-pastas?token=...), nuoroda ateina laiške po registracijos.
// Patvirtinti gali tik prisijungusi ta pati paskyra, todėl neprisijungusį pirmiausia siunčiame prisijungti.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import '../styles/auth.css';
import { homeFor, postJson, studentActivityPath } from './auth.js';
import { verifyKey } from './emailNotice.js';
import { getLang, t } from './i18n.js';
import { getCurrentUser, setupPage } from './layout.js';
import { readActivityParam } from './share.js';

const token = new URLSearchParams(globalThis.location.search).get('token') ?? '';
// Veikla, į kurią mokinys norėjo užsirašyti prieš registraciją (null – tokios nėra).
const activityId = readActivityParam(globalThis.location.search);
const link = document.querySelector('[data-verify-link]');
// Kas rodoma: 'loading', 'login', 'done', 'invalid', 'otherAccount' arba 'failed'.
let view = 'loading';
let user = null;

function render(lang) {
  document.title = t('verify.pageTitle', lang);
  document.querySelector('[data-verify-text]').textContent = t(
    verifyKey(`verify.${view}`, user),
    lang,
  );
  link.hidden = view === 'loading';
  if (view === 'done' && activityId && user.role === 'student') {
    link.href = studentActivityPath(activityId);
    link.textContent = t('verify.toActivity', lang);
  } else if (user) {
    link.href = homeFor(user);
    link.textContent = t('verify.toArea', lang);
  } else {
    const next = `/el-pastas?token=${token}${activityId ? `&veikla=${activityId}` : ''}`;
    link.href = `/prisijungti?next=${encodeURIComponent(next)}`;
    link.textContent = t('verify.loginButton', lang);
  }
}

async function confirm() {
  user = await getCurrentUser();
  if (!user) return 'login';
  try {
    const { data } = await postJson('/api/el-pastas.php', { action: 'confirm', token });
    if (data.ok) {
      globalThis.history.replaceState(null, '', '/el-pastas'); // panaudoto žetono adrese nebereikia
      return 'done';
    }
    if (data.error === 'verify.invalid') return 'invalid';
    if (data.error === 'verify.otherAccount' || data.error === 'role') return 'otherAccount';
  } catch {
    // Tinklo klaida.
  }
  return 'failed';
}

setupPage({ page: 'el-pastas', render });
confirm().then((result) => {
  view = result;
  render(getLang());
});
