// Mokytojo erdvė: puslapis „Kaip tai veikia“ (mokytojas/apie.html).
// Paprastas aprašymas: kas yra Voluntis, ką daro mokiniai ir ką daro mokytojas.
// Tekstai – messages/teacherGuide.js. Čia tik sudedame žingsnių korteles.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { t } from './i18n.js';
import { el, setupPage } from './layout.js';
import { GUIDE_STEPS } from './messages/teacherGuide.js';
import { setupScrollProgress } from './scroll-progress.js';

/**
 * Sudeda sunumeruotas korteles į sąrašą.
 * prefix – tekstų rakto pradžia, pvz. 'guide.student' -> 'guide.student1.title'.
 * numbered – ar rodyti spalvotą skaičių (bloke „Trumpai“ skaičių nereikia).
 */
function renderGuideSteps(list, prefix, count, language, numbered = true) {
  const items = [];
  for (let i = 1; i <= count; i++) {
    const li = el('li', `t-step t-step-${i}`);
    if (numbered) {
      const num = el('span', 't-step-num', String(i));
      num.setAttribute('aria-hidden', 'true');
      li.append(num);
    }
    li.append(
      el('h3', '', t(`${prefix}${i}.title`, language)),
      el('p', '', t(`${prefix}${i}.text`, language)),
    );
    items.push(li);
  }
  list.replaceChildren(...items);
}

function render(language) {
  document.title = t('guide.pageTitle', language);
  for (const [name, count] of Object.entries(GUIDE_STEPS)) {
    const list = document.querySelector(`[data-guide="${name}"]`);
    renderGuideSteps(list, `guide.${name}`, count, language, name !== 'about');
  }
}

setupPage({ page: 'apie', render });
// Slinkimo juosta kairėje, kaip pagrindiniame puslapyje (matoma tik plačiame ekrane).
setupScrollProgress(document.querySelector('[data-site-header]'));
