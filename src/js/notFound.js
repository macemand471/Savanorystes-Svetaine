// Puslapis „Nerasta“ (404.html). Serveris jį rodo vietoj neegzistuojančio adreso
// (public/.htaccess: ErrorDocument 404), kad lankytojas matytų mūsų puslapį, ne Hostinger.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css';
import { t } from './i18n.js';
import { setupPage } from './layout.js';

setupPage({
  page: 'notFound',
  render(lang) {
    document.title = t('notFound.pageTitle', lang);
  },
});
