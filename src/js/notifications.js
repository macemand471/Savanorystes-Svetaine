// Pranešimų apie naujas veiklas puslapis (/pranesimai). Nuorodos ateina laiškuose:
//   ?patvirtinti=<žetonas> – pradėti gauti laiškus, ?atsisakyti=<žetonas> – nebegauti.
// Veiksmas atliekamas tik paspaudus mygtuką: pašto programos nuorodas kartais atidaro pačios.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import '../styles/auth.css';
import { postJson } from './auth.js';
import { getLang, t } from './i18n.js';
import { setupPage } from './layout.js';
import { setLoading } from './password-field.js';

/** { action, token } iš nuorodos arba null, jei nuoroda netinkama. */
export function readNotificationLink(search) {
  const params = new URLSearchParams(search);
  const action = params.has('atsisakyti') ? 'unsubscribe' : 'confirm';
  const token = params.get(action === 'confirm' ? 'patvirtinti' : 'atsisakyti') ?? '';
  return /^[0-9a-f]{64}$/.test(token) ? { action, token } : null;
}

function start() {
  const form = document.querySelector('[data-notifications]');
  const text = document.querySelector('[data-notifications-text]');
  const failed = document.querySelector('[data-notifications-failed]');
  const home = document.querySelector('[data-notifications-home]');
  const link = readNotificationLink(globalThis.location.search);
  // Žetoną iš adreso pašaliname, kad neliktų naršyklės istorijoje.
  if (link) globalThis.history.replaceState(null, '', '/pranesimai');
  // Kas rodoma: 'confirm', 'unsubscribe' (klausimas), 'confirmDone', 'unsubscribeDone' arba 'invalid'.
  let view = link?.action ?? 'invalid';
  let hasFailed = false;

  function render(lang) {
    const asking = view === link?.action;
    document.title = t('notify.pageTitle', lang);
    text.textContent = t(`notify.${view}`, lang);
    form.hidden = !asking;
    home.hidden = asking;
    if (asking) form.querySelector('button').textContent = t(`notify.${view}Button`, lang);
    failed.textContent = hasFailed ? t('notify.failed', lang) : '';
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hasFailed = false;
    setLoading(form, true);
    try {
      const { status, data } = await postJson('/api/pranesimai.php', link);
      if (data.ok) view = `${link.action}Done`;
      else if (status === 404) view = 'invalid';
      else hasFailed = true;
    } catch {
      hasFailed = true;
    }
    setLoading(form, false);
    render(getLang());
    if (!hasFailed) text.focus(); // paspaustas mygtukas dingo
  });

  setupPage({ page: 'pranesimai', render });
}

if (document.querySelector('[data-notifications]')) start();
