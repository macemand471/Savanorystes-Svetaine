// Mokytojo erdvė: mokyklos veiklų puslapis (mokytojas/veiklos.html).
// Sąrašas, tuščia būsena „Kol kas nėra sukurtų veiklų“ ir langas naujai veiklai sukurti.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { sampleTeacher } from '../data/sampleTeacher.js';
import { t } from './i18n.js';
import { flashStatus, setupPage } from './layout.js';
import { renderActivityList, setupActivityDialog } from './schoolActivities.js';

const lang = () => document.documentElement.lang;
// Klasės kol kas pavyzdinės, tos pačios kaip puslapyje „Klasės“.
const classes = sampleTeacher.classes;

const openDialog = setupActivityDialog({
  getClasses: () => classes,
  getLanguage: lang,
  onCreated: (activity) => {
    const language = lang();
    render(language);
    flashStatus(
      document.querySelector('[data-activity-status]'),
      `${t('tch.activityCreated', language)}: ${activity.title}`,
      8000,
    );
  },
});

function render(language) {
  document.title = t('tch.activitiesPageTitle', language);
  const count = renderActivityList(document.querySelector('[data-activity-list]'), {
    classes,
    language,
    onCreate: openDialog,
  });
  // Kai veiklų nėra, mygtukas „Sukurti veiklą“ rodomas tuščioje būsenoje, todėl viršuje jo nekartojame.
  document.querySelector('[data-top-create]').hidden = count === 0;
}

setupPage({ page: 'mokyklos-veiklos', render });
