// Organizacijų puslapis: nuosekli instrukcija, kaip organizacijai naudotis Voluntis.
// Trys etapai (Pradžia, Veiklos, Valandos) su žingsnių kortelėmis ir ikonomis,
// „Ko jums daryti nereikia“ ir dažni klausimai. Registracija – puslapyje /registracija.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/guide.css';
import { t } from './i18n.js';
import { setupFaq, setupPage } from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion } from './motion.js';
import { renderGuide, setupGuideReveal } from './guide.js';
import { setupScrollProgress } from './scroll-progress.js';

/**
 * Instrukcijos etapai: sekcijos id faile organizacijoms.html ir kiek jame žingsnių.
 * Žingsnio tekstai – messages/orgs.js: 'orgs.guide{N}.title' ir '.text'
 * (N – žingsnio numeris, skaičiuojamas ištisai per visus etapus).
 */
export const ORG_GUIDE_PHASES = [
  { id: 'pradzia', steps: 3 },
  { id: 'veiklos', steps: 4 },
  { id: 'valandos', steps: 3 },
];

/** Kiekvieno žingsnio ikona (SVG linijos, 24×24). Raktas – žingsnio numeris. */
const STEP_ICONS = {
  // 1. Registracija: pastatas
  1: ['M5 21V5l7-2.5L19 5v16', 'M3 21h18', 'M9 8h2M13 8h2M9 12h2M13 12h2', 'M10.5 21v-4h3v4'],
  // 2. Patikrinimas: skydas su varnele
  2: ['M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z', 'M8.5 12l2.5 2.5 4.5-5'],
  // 3. Prisijungti: rodyklė į duris
  3: ['M14 4h5v16h-5', 'M3 12h11M10 8l4 4-4 4'],
  // 4. Nauja veikla: kvadratas su pliusu
  4: ['M4 4h16v16H4z', 'M12 8v8M8 12h8'],
  // 5. Vieta žemėlapyje: smeigtukas
  5: [
    'M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z',
    'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  ],
  // 6. Paskelbti: popierinis lėktuvėlis
  6: ['M21 3L3 10.5l7 2.5 2.5 7z', 'M21 3L10 13'],
  // 7. Redaguoti: pieštukas
  7: ['M4 20h4L19 9l-4-4L4 16z', 'M14 6l4 4'],
  // 8. Veikla įvyksta: kalendorius
  8: ['M4 6h16v14H4z', 'M4 10h16M8 3v4M16 3v4'],
  // 9. Patvirtinti valandas: sąrašas su varnelėmis
  9: ['M10 6h10M10 12h10M10 18h10', 'M4 6l1.2 1.2L7.5 5M4 12l1.2 1.2L7.5 11M4 18l1.2 1.2L7.5 17'],
  // 10. Mokinys gauna valandas: žmogus su varnele
  10: [
    'M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    'M3 21c0-3.9 3.1-7 7-7 1.6 0 3 .5 4.2 1.4',
    'M16 18l2 2 4-4',
  ],
};

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'orgs.faq', 4, {
  ask: { labelKey: 'ask.title', onClick: setupAsk({ formal: true }) },
});

function render(language) {
  document.title = t('orgs.pageTitle', language);
  renderGuide({ phases: ORG_GUIDE_PHASES, keyPrefix: 'orgs.guide', icons: STEP_ICONS, language });
  renderFaq(language);
}

setupPage({ page: 'organizacijoms', render });
// Slinkimo juosta kairėje, kaip pagrindiniame puslapyje (matoma tik plačiame ekrane).
setupScrollProgress(document.querySelector('[data-site-header]'));
setupPageMotion({ repeat: true });
// Žingsniai atsiranda slenkant, kiekvieno etapo – iš eilės.
setupGuideReveal({ repeat: true });
