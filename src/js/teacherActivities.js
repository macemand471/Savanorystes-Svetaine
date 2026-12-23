// Mokytojo erdvė: mokyklos veiklų puslapis (mokytojas/veiklos.html). Tas pats skriptas ir mokyklos
// erdvėje (mokykla/veiklos.html): mokyklos veiklas mato tik jos klasių mokiniai.
// Sąrašas, tuščia būsena „Kol kas nėra sukurtų veiklų“ ir langas naujai veiklai sukurti.
// Veiklos ir klasės – iš duomenų bazės (migracijos 010 ir 011).
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/organization.css';
import '../styles/teacher.css';
import { t } from './i18n.js';
import { flashStatus, getCurrentUser, setupPage } from './layout.js';
import {
  fetchSchoolActivities,
  renderActivityList,
  setupActivityDialog,
  showSchoolApproval,
} from './schoolActivities.js';
import { fetchTeacherClasses } from './teacherClasses.js';

const lang = () => document.documentElement.lang;
// Klasės, kurioms galima skirti veiklą (varnelėms lange ir pavadinimams sąraše), ir mokytojo veiklos. Užpildoma iš serverio.
let classes = [];
let activities = [];
// Mokyklos erdvėje: jos patvirtintų mokytojų veiklos (tik peržiūrai). Mokytojui – visada tuščia.
let teacherActivities = [];
// Ar mokykla gali skirti veiklą visai mokyklai (jungiklis lange).
let canSchoolWide = false;
// Klaida, jei veiklų gauti nepavyko (pvz. dar nepaleista migracija 011).
let loadError = null;

/** Įdeda naują ar pakeistą veiklą į sąrašą (pagal id). */
function remember(activity) {
  activities = [...activities.filter((a) => a.id !== activity.id), activity];
}

/** Perpiešia sąrašą ir trumpai parodo pranešimą, pvz. „Veikla sukurta: …“. */
function announce(key, activity) {
  const language = lang();
  remember(activity);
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
  getCanSchoolWide: () => canSchoolWide,
  onCreated: (activity) => announce('tch.activityCreated', activity),
  onEdited: (activity) => announce('tch.activitySaved', activity),
});

/** Po atšaukimo ar atkūrimo. „kept“ – mokytojas persigalvojo, tik grąžiname mygtukus. */
function onChange(activity, what) {
  if (what === 'cancelled') announce('tch.activityCancelled', activity);
  else if (what === 'restored') announce('tch.activityRestored', activity);
  else if (what === 'kept') render(lang());
  else {
    // Nepavyko (what – klaidos raktas): sąrašas lieka koks buvo.
    render(lang());
    flashStatus(document.querySelector('[data-activity-status]'), t(what, lang()), 8000);
  }
}

function render(language) {
  document.title = t('tch.activitiesPageTitle', language);
  const list = document.querySelector('[data-activity-list]');
  const count = renderActivityList(list, {
    activities,
    classes,
    language,
    onCreate: dialog.open,
    onEdit: dialog.edit,
    onChange,
  });
  renderTeacherActivities(language);
  // Kai veiklų nėra, mygtukas „Sukurti veiklą“ rodomas tuščioje būsenoje, todėl viršuje jo nekartojame.
  document.querySelector('[data-top-create]').hidden = count === 0;
  // Klaida lieka matoma, kol puslapis neperkrautas (ne trumpas pranešimas).
  if (loadError)
    document.querySelector('[data-activity-status]').textContent = t(loadError, language);
}

/** Mokyklos erdvė: skiltis „Jūsų mokytojų veiklos“. Kai veiklų nėra, skilties nerodome. */
function renderTeacherActivities(language) {
  const list = document.querySelector('[data-teacher-activity-list]');
  if (!list) return; // mokytojo erdvėje šios skilties nėra
  const count = renderActivityList(list, {
    activities: teacherActivities,
    classes,
    language,
    readOnly: true,
  });
  list.closest('section').hidden = count === 0;
  // Didelis tarpas apačioje – tik po paskutinės matomos skilties.
  document
    .querySelector('[data-activity-list]')
    .closest('section')
    .classList.toggle('g-last', count === 0);
}

setupPage({ page: 'mokyklos-veiklos', render });
getCurrentUser().then(showSchoolApproval);
Promise.all([fetchTeacherClasses(), fetchSchoolActivities()]).then(([classResult, result]) => {
  // Varnelėms – ir kitų mokyklos mokytojų klasės (serveris jas atsiunčia kartu su veiklomis).
  classes = result.classes ?? (classResult.ready ? classResult.classes : []);
  activities = result.ready ? result.activities : [];
  teacherActivities = result.ready ? result.teacherActivities : [];
  canSchoolWide = result.canSchoolWide === true;
  loadError = result.ready ? null : result.error;
  render(lang());
});
