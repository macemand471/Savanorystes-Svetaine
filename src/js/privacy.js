// Privatumo puslapis: tik bendras viršus, apačia ir vertimai.
import '../styles/base.css';
import '../styles/pages.css';
import { t } from './i18n.js';
import { setupPage } from './layout.js';
import { setupPageMotion } from './motion.js';

setupPage({
  page: 'privatumas',
  render: (lang) => {
    document.title = `${t('nav.privacy', lang)} – Voluntis`;
  },
});
setupPageMotion();
