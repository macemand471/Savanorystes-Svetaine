// Paprasti LT/EN vertimai. Elementai su data-i18n="raktas" gauna tekstą iš čia.
export const LANGS = ['lt', 'en'];
const STORAGE_KEY = 'voluntis-lang';

export const messages = {
  lt: {
    'nav.home': 'Pradžia',
    'nav.opportunities': 'Veiklos',
    'nav.teachers': 'Mokytojams',
    'nav.organizations': 'Organizacijoms',
    'nav.privacy': 'Privatumas',
    'lang.switch': 'EN',
    'lang.label': 'Switch to English',
    skip: 'Pereiti prie turinio',
    footer: 'Voluntis – socialinė-pilietinė veikla Vilniaus mokykloms.',
    'home.title': 'Rask savanorystę savo rajone',
    'home.lead':
      'Voluntis padeda 14–18 metų Vilniaus mokiniams rasti socialinės-pilietinės veiklos, o patikrintos organizacijos patvirtina atidirbtas valandas.',
    'home.cta': 'Peržiūrėti veiklas',
    'home.upcoming': 'Artimiausios veiklos',
    'home.how': 'Kaip tai veikia',
    'home.step1': 'Prisijunk prie savo klasės su mokytojo duotu kodu.',
    'home.step2': 'Rink veiklą pagal rajoną ir sritį, užsiregistruok.',
    'home.step3': 'Po veiklos organizacija patvirtina tavo valandas.',
    'home.step4': 'Parašyk refleksiją ir stebėk pažangą iki privalomos normos.',
    'opps.title': 'Savanorystės veiklos',
    'filters.search': 'Paieška',
    'filters.searchPlaceholder': 'Pvz. vaikai, parkas…',
    'filters.district': 'Rajonas',
    'filters.allDistricts': 'Visi rajonai',
    'filters.category': 'Sritis',
    'filters.allCategories': 'Visos sritys',
    'opps.empty': 'Pagal pasirinktus filtrus veiklų nerasta.',
    'opps.verified': 'Patikrinta organizacija',
    'opps.hours': 'val.',
    'teachers.title': 'Mokytojams',
    'teachers.lead':
      'Sukurkite klasę, pasidalinkite prisijungimo kodu ir matykite kiekvieno mokinio patvirtintas valandas, refleksijas ir pažangą.',
    'teachers.demo': 'Klasės pavyzdys',
    'teachers.demoNote': 'Pavyzdiniai duomenys. Tikri duomenys atsiras prijungus duomenų bazę.',
    'teachers.code': 'Prisijungimo kodas',
    'teachers.norm': 'Privaloma norma',
    'teachers.student': 'Mokinys',
    'teachers.hours': 'Patvirtintos valandos',
    'teachers.reflections': 'Refleksijos',
    'teachers.progress': 'Pažanga',
    'teachers.export': 'Eksportuoti CSV dienynui',
    'orgs.title': 'Organizacijoms',
    'orgs.lead':
      'Skelbkite veiklas mokiniams ir po veiklos patvirtinkite jų valandas. Prieš skelbiant, organizacija patikrinama.',
    'orgs.step1': 'Pateikite organizacijos duomenis patikrinimui.',
    'orgs.step2': 'Įkelkite veiklą: rajonas, sritis, data, trukmė.',
    'orgs.step3': 'Po veiklos pažymėkite dalyvavusius mokinius ir patvirtinkite valandas.',
    'privacy.title': 'Privatumas ir BDAR',
    'privacy.lead':
      'Platformą naudoja nepilnamečiai, todėl renkame tik būtinus duomenis ir juos saugome atsakingai.',
    'privacy.p1':
      'Renkame tik tai, ko reikia valandoms apskaityti: vardą, klasę, veiklas ir valandas.',
    'privacy.p2':
      'Mokinio duomenis mato tik jo mokytojas ir organizacija, kurios veikloje jis dalyvavo.',
    'privacy.p3': 'Duomenys ištrinami pasibaigus mokslo metams arba paprašius.',
    'privacy.draft':
      'Tai juodraštis. Prieš paleidžiant platformą tekstą turi peržiūrėti duomenų apsaugos specialistas.',
  },
  en: {
    'nav.home': 'Home',
    'nav.opportunities': 'Opportunities',
    'nav.teachers': 'For teachers',
    'nav.organizations': 'For organisations',
    'nav.privacy': 'Privacy',
    'lang.switch': 'LT',
    'lang.label': 'Perjungti į lietuvių kalbą',
    skip: 'Skip to content',
    footer: 'Voluntis – civic and social activities for Vilnius schools.',
    'home.title': 'Find volunteering in your district',
    'home.lead':
      'Voluntis helps Vilnius students aged 14–18 find civic and social activities, and verified organisations confirm the hours they complete.',
    'home.cta': 'Browse opportunities',
    'home.upcoming': 'Upcoming opportunities',
    'home.how': 'How it works',
    'home.step1': 'Join your class with the code your teacher gives you.',
    'home.step2': 'Pick an activity by district and area, and sign up.',
    'home.step3': 'After the activity, the organisation confirms your hours.',
    'home.step4': 'Write a reflection and track your progress to the required total.',
    'opps.title': 'Volunteering opportunities',
    'filters.search': 'Search',
    'filters.searchPlaceholder': 'e.g. children, park…',
    'filters.district': 'District',
    'filters.allDistricts': 'All districts',
    'filters.category': 'Area',
    'filters.allCategories': 'All areas',
    'opps.empty': 'No opportunities match these filters.',
    'opps.verified': 'Verified organisation',
    'opps.hours': 'h',
    'teachers.title': 'For teachers',
    'teachers.lead':
      "Create a class, share its join code, and see each student's confirmed hours, reflections and progress.",
    'teachers.demo': 'Example class',
    'teachers.demoNote': 'Sample data. Real data will appear once the database is connected.',
    'teachers.code': 'Join code',
    'teachers.norm': 'Required hours',
    'teachers.student': 'Student',
    'teachers.hours': 'Confirmed hours',
    'teachers.reflections': 'Reflections',
    'teachers.progress': 'Progress',
    'teachers.export': 'Export CSV for e-diary',
    'orgs.title': 'For organisations',
    'orgs.lead':
      'Post activities for students and confirm their hours afterwards. Organisations are verified before they can post.',
    'orgs.step1': 'Submit your organisation details for verification.',
    'orgs.step2': 'Post an activity: district, area, date and duration.',
    'orgs.step3': 'After the activity, mark who took part and confirm their hours.',
    'privacy.title': 'Privacy and GDPR',
    'privacy.lead':
      'The platform is used by minors, so we collect only what is necessary and keep it safe.',
    'privacy.p1': 'We collect only what hour tracking needs: name, class, activities and hours.',
    'privacy.p2':
      "A student's data is visible only to their teacher and to organisations whose activity they joined.",
    'privacy.p3': 'Data is deleted at the end of the school year or on request.',
    'privacy.draft': 'This is a draft. A data protection specialist must review it before launch.',
  },
};

export function getLang() {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
  return LANGS.includes(saved) ? saved : 'lt';
}

export function setLang(lang) {
  globalThis.localStorage?.setItem(STORAGE_KEY, lang);
}

export function t(key, lang = getLang()) {
  return messages[lang]?.[key] ?? messages.lt[key] ?? key;
}

/** Išverčia visus puslapio elementus su data-i18n ir data-i18n-placeholder. */
export function applyTranslations(root = document, lang = getLang()) {
  document.documentElement.lang = lang;
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n, lang);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder, lang);
  });
  root.querySelectorAll('[data-i18n-label]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel, lang));
  });
}
