// Mokytojo erdvė: mokyklos veiklų puslapis (mokytojas/veiklos.html).
// Sąrašas, tuščia būsena „Kol kas nėra sukurtų veiklų“ ir langas naujai veiklai sukurti.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { t } from './i18n.js';
import { flashStatus, setupPage } from './layout.js';
import { renderActivityList, setupActivityDialog } from './schoolActivities.js';
import { loadAllClasses } from './teacherClasses.js';

const lang = () => document.documentElement.lang;
// Tos pačios klasės kaip puslapyje „Klasės“ (pavyzdinės ir naujai sukurtos).
const classes = loadAllClasses();

/** Perpiešia sąrašą ir trumpai parodo pranešimą, pvz. „Veikla sukurta: …“. */
function announce(key, activity) {
  const language = lang();
  render(language);
  flashStatus(
    document.querySelector('[data-activity-status]'),
    `${t(key, language)}: ${activity.title}`,
    8000,
  );
}

const dialog = setupActivityDialog({
  getClasses: () => classes,
  getLanguage: lang,
  onCreated: (activity) => announce('tch.activityCreated', activity),
  onEdited: (activity) => announce('tch.activitySaved', activity),
});

/** Po atšaukimo ar atkūrimo. „kept“ – mokytojas persigalvojo, tik grąžiname mygtukus. */
function onChange(activity, what) {
  if (what === 'cancelled') announce('tch.activityCancelled', activity);
  else if (what === 'restored') announce('tch.activityRestored', activity);
  else render(lang());
}

function render(language) {
  document.title = t('tch.activitiesPageTitle', language);
  const count = renderActivityList(document.querySelector('[data-activity-list]'), {
    classes,
    language,
    onCreate: dialog.open,
    onEdit: dialog.edit,
    onChange,
  });
  // Kai veiklų nėra, mygtukas „Sukurti veiklą“ rodomas tuščioje būsenoje, todėl viršuje jo nekartojame.
  document.querySelector('[data-top-create]').hidden = count === 0;
}

setupPage({ page: 'mokyklos-veiklos', render });
