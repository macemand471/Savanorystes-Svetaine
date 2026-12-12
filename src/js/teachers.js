// Mokytojų puslapis: nuosekli instrukcija, kaip mokytojui naudotis Voluntis.
// Trys etapai, kiekviename sunumeruoti žingsniai ir „Kur spausti“ – mygtukų pavadinimai
// tokie pat kaip mokytojo erdvėje (imame tuos pačius tekstų raktus, todėl pervadinus
// mygtuką erdvėje, jis pasikeis ir čia). Taip pat „Sukurti klasę“ mygtukas ir DUK.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import { t } from './i18n.js';
import { createClassHref, logOut } from './auth.js';
import { el, getCurrentUser, openDialog, setupDialog, setupFaq, setupPage } from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion, setupReveal } from './motion.js';

/**
 * Instrukcijos žingsniai pagal etapus.
 * Žingsnio tekstai – messages/teachers.js: 'teachers.guide{N}.title' ir '.text' (N – žingsnio numeris).
 * clicks – mygtukų tekstų raktai iš eilės (ką spausti). byStudent – šį žingsnį daro mokinys.
 * Etapo `id` – sekcijos id faile mokytojams.html (naudojamas nuorodoms viršuje).
 */
export const GUIDE_PHASES = [
  {
    id: 'pradzia',
    steps: [
      { clicks: ['nav.register', 'register.role.teacher', 'register.submit'] },
      { clicks: ['nav.login', 'login.submit'] },
      { clicks: ['tch.newClass', 'teachers.createButton'] },
      { clicks: ['tch.editClass', 'tch.saveClass'] },
    ],
  },
  {
    id: 'mokiniai',
    steps: [
      { clicks: ['tch.qrButton'] },
      { clicks: ['join.button', 'join.submit'], byStudent: true },
      { clicks: ['tch.tabRequests', 'tch.accept'] },
    ],
  },
  {
    id: 'valandos',
    steps: [
      { clicks: ['nav.classes', 'teachers.tab.students'] },
      { clicks: ['nav.schoolActivities', 'tch.createActivity', 'tch.createButton'] },
      { clicks: ['teachers.tab.pending', 'teachers.confirm'] },
      { clicks: ['teachers.tab.export', 'teachers.download'] },
    ],
  },
];

/** Pirmo etapo žingsnio numeris (žingsniai numeruojami ištisai per visus etapus). */
function firstStepNumber(phaseIndex) {
  let number = 1;
  for (let i = 0; i < phaseIndex; i++) number += GUIDE_PHASES[i].steps.length;
  return number;
}

// ---------- „Kur spausti“: mygtukų seka ----------

/** Mažas pelės žymeklio ženkliukas prie „Kur spausti“. */
function cursorIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('tg-cursor');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M5 3l14 8-6.5 1.5L9 19z');
  svg.append(path);
  return svg;
}

function renderClickPath(step, language) {
  const where = el('div', 'tg-where');
  const label = el('p', 'tg-where-label');
  label.append(
    cursorIcon(),
    el('span', '', t(step.byStudent ? 'teachers.whereStudent' : 'teachers.where', language)),
  );
  const path = el('ol', 'tg-path');
  step.clicks.forEach((key, index) => {
    const chip = el('span', 'tg-chip', t(key, language));
    // Kiekvienas mygtukas užvedus pelę užsidega šiek tiek vėliau už ankstesnį.
    chip.style.setProperty('--chip-i', String(index));
    const item = el('li', 'tg-path-item');
    item.append(chip);
    path.append(item);
  });
  where.append(label, path);
  return where;
}

// ---------- Žingsniai ir turinys ----------

function renderStep(step, number, language) {
  // Kortelių spalvos kartojasi kas 4 žingsnius (žalia, geltona, alyvinė, terakotos).
  const li = el('li', `tg-step tg-c${((number - 1) % 4) + 1}`);
  const num = el('span', 'tg-num', String(number));
  num.setAttribute('aria-hidden', 'true');
  const body = el('div', 'tg-body');
  const title = el('h3', 'tg-step-title');
  title.append(el('span', 'tg-hl', t(`teachers.guide${number}.title`, language)));
  body.append(
    title,
    el('p', 'tg-step-text', t(`teachers.guide${number}.text`, language)),
    renderClickPath(step, language),
  );
  li.append(num, body);
  return li;
}

function renderGuide(language) {
  GUIDE_PHASES.forEach((phase, index) => {
    const list = document.querySelector(`[data-guide-phase="${index + 1}"]`);
    const first = firstStepNumber(index);
    list.start = first; // ekrano skaitytuvas skaitys teisingą numerį
    list.replaceChildren(...phase.steps.map((step, i) => renderStep(step, first + i, language)));
  });
}

/** Viršutinėje kortelėje – trys etapai su nuorodomis ir žingsnių numeriais. */
function renderToc(language) {
  const list = document.querySelector('[data-guide-toc]');
  list.replaceChildren(
    ...GUIDE_PHASES.map((phase, index) => {
      const first = firstStepNumber(index);
      const last = first + phase.steps.length - 1;
      const link = el('a', 'tg-toc-link');
      link.href = `#${phase.id}`;
      link.append(
        el('span', 'tg-toc-range', `${first}–${last}`),
        el('span', 'tg-toc-name', t(`teachers.phase${index + 1}.title`, language)),
      );
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arrow.setAttribute('viewBox', '0 0 24 24');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.classList.add('tg-toc-arrow');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M12 5v14M6 13l6 6 6-6');
      arrow.append(path);
      link.append(arrow);
      const item = el('li');
      item.append(link);
      return item;
    }),
  );
}

// ---------- „Sukurti klasę“ ----------

// Klasę kuria tik prisijungęs mokytojas savo erdvėje (žr. createClassHref faile auth.js).
// Neprisijungusį mygtukas veda prisijungti. Prisijungusiam kitos rolės vartotojui
// (pvz. organizacijai) vietoj prisijungimo formos parodome paaiškinimą.
async function setupCreateClassLinks() {
  const user = await getCurrentUser();
  const links = document.querySelectorAll('[data-create-class]');
  for (const link of links) link.href = createClassHref(user);
  if (!user || user.role === 'teacher') return;

  const dialog = document.getElementById('tik-mokytojams');
  setupDialog(dialog);
  for (const link of links) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog(dialog);
    });
  }
  // Nauja paskyra kuriama atsijungus, kitaip registracija liktų prisijungus kaip organizacija.
  const register = dialog.querySelector('[data-register-teacher]');
  register.addEventListener('click', async () => {
    register.disabled = true;
    await logOut();
    globalThis.location.assign('/registracija?role=teacher');
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'teachers.faq', 4, {
  ask: { labelKey: 'ask.title', onClick: setupAsk({ formal: true }) },
});

function render(language) {
  document.title = t('teachers.pageTitle', language);
  renderToc(language);
  renderGuide(language);
  renderFaq(language);
}

setupCreateClassLinks();
setupPage({ page: 'mokytojams', render });
setupPageMotion();
// Žingsniai atsiranda slenkant, kiekvieno etapo – iš eilės (skaičiuojame atskirai kiekvienam etapui).
setupReveal([{ selector: '.tg-phase-head' }, { selector: '.tg-not' }]);
document.querySelectorAll('.tg-steps').forEach((list) => {
  setupReveal([{ selector: ':scope > li', stagger: true }], list);
});
