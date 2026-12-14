// Paprasti LT/EN vertimai. Elementai su data-i18n="raktas" gauna tekstą iš čia.
import home from './messages/home.js';
import schools from './messages/schools.js';
import teachers from './messages/teachers.js';
import students from './messages/students.js';
import orgs from './messages/orgs.js';
import activities from './messages/activities.js';
import register from './messages/register.js';
import auth from './messages/auth.js';
import student from './messages/student.js';
import organization from './messages/organization.js';
import teacher from './messages/teacher.js';
import teacherGuide from './messages/teacherGuide.js';
import admin from './messages/admin.js';
import settings from './messages/settings.js';
import consent from './messages/consent.js';
import signup from './messages/signup.js';
import studentMap from './messages/studentMap.js';

export const LANGS = ['lt', 'en'];
const STORAGE_KEY = 'voluntis-lang';

export const messages = {
  lt: {
    'nav.home': 'Pradžia',
    'nav.opportunities': 'Veiklos',
    'nav.students': 'Mokiniams',
    'nav.teachers': 'Mokytojams',
    'nav.organizations': 'Organizacijoms',
    'nav.privacy': 'Privatumas',
    skip: 'Pereiti prie turinio',
    footer: 'Voluntis – socialinė-pilietinė veikla Vilniaus mokykloms.',
    'nav.schools': 'Mokykloms',
    'nav.map': 'Žemėlapis',
    'nav.main': 'Pagrindinis meniu',
    'nav.legal': 'Teisinė informacija',
    'nav.menu': 'Meniu',
    'nav.area': 'Erdvės meniu',
    'nav.profile': 'Mano profilis',
    'nav.dashboard': 'Skydelis',
    'nav.controlPanel': 'Valdymo skydelis',
    'nav.adminPanel': 'Administratoriaus skydelis',
    'nav.adminPanelShort': 'Admino skydelis',
    'nav.toSite': 'Į svetainę',
    'nav.backToTop': 'Į viršų',
    'nav.newActivity': 'Nauja veikla',
    'nav.confirmHours': 'Patvirtinti valandas',
    'nav.volunteers': 'Savanoriai',
    'nav.classes': 'Klasės',
    'nav.schoolActivities': 'Mokyklos veiklos',
    'nav.howItWorks': 'Kaip tai veikia',
    'form.errorEmail': 'Įrašykite teisingą el. pašto adresą, pvz. vardas@mokykla.lt.',
    'form.sent': 'Ačiū! Žinučių siuntimas dar kuriamas, todėl ši žinutė kol kas niekur neišsiųsta.',
    'demo.note': 'Pavyzdiniai duomenys',
    'demo.local': 'Tai pavyzdys: pakeitimai kol kas niekur neišsaugomi.',
    'common.close': 'Uždaryti',
    'logo.label': 'Voluntis pradžia',
    'home.title': 'Rask savanorystę savo rajone',
    'home.lead':
      'Pasirink rajoną žemėlapyje ir pamatyk, kur netoli namų gali padėti. Atidirbtas valandas patvirtina patikrintos organizacijos.',
    'home.cta': 'Rasti veiklą rajone',
    'studentMap.eyebrow': '5–12 klasių Vilniaus mokiniams',
    'home.city.eyebrow': 'Socialinė-pilietinė veikla Vilniuje',
    'home.city.label': 'Vilniaus žemėlapis: pasviręs 3D miesto maketas. Duomenys: OpenStreetMap.',
    'home.city.lead':
      'Pamatyk, kur netoli namų gali padėti. Atidirbtas valandas patvirtina patikrintos organizacijos.',
    'home.city.loading': 'Kraunamas Vilniaus žemėlapis…',
    'home.city.error': 'Žemėlapio nepavyko parodyti.',
    'home.city.noWebgl': 'Ši naršyklė negali parodyti 3D žemėlapio.',
    'home.city.credit': '© OpenStreetMap bendraautoriai',
    'home.mapLabel': 'Vilniaus rajonų žemėlapis. Pasirink rajoną.',
    'home.picked': 'Pasirinktas rajonas',
    'home.pickPrompt': 'Pasirink rajoną',
    'home.pickHint': 'Paspausk ant žemėlapio ir pamatysi, kokios veiklos vyksta netoli tavęs.',
    'home.upcoming': 'Artimiausios veiklos',
    'home.showActivities': 'Rodyti veiklas',
    'home.mapCredit': 'Rajonų ribos: © OpenStreetMap bendraautoriai.',
    'home.count.one': 'veikla',
    'home.count.few': 'veiklos',
    'home.count.other': 'veiklų',
    'home.districtEmpty':
      'Šiame rajone veiklų kol kas nėra. Pasirink kitą rajoną arba peržiūrėk visas veiklas.',
    'home.noneYet':
      'Kol kas veiklų nėra. Organizacijos jas įkels jau netrukus – naujos veiklos atsiras žemėlapyje.',
    'home.more': 'Plačiau',
    'home.moreLabel': 'Plačiau apie veiklą',
    'home.place': 'Vilnius',
    'home.hoursShort': 'val.',
    'home.searchTitle': 'Ieškok to, kas tau įdomu',
    'home.searchLead':
      'Įrašyk, ką nori veikti: gyvūnai, vaikai, sportas ar parkai. Ieškok visame Vilniuje arba savo rajone.',
    'home.searchWhat': 'Ką nori veikti?',
    'home.searchAll': 'Visas Vilnius',
    'home.searchButton': 'Ieškoti',
    'home.slogan': '„Maži darbai prie namų keičia visą Vilnių.“',
    'home.areasTitle': 'Kur gali prisidėti',
    'home.area.social': 'Padėk senjorams, maisto bankams ir šeimoms, kurioms reikia pagalbos.',
    'home.area.animals': 'Vedžiok prieglaudos šunis ir padėk prižiūrėti gyvūnus.',
    'home.area.education': 'Padėk vaikams ruošti pamokas ir vesti užsiėmimus.',
    'home.area.environment': 'Tvarkyk parkus, sodink medžius ir dalyvauk talkose.',
    'home.area.culture': 'Pasitik lankytojus muziejuose ir padėk per renginius.',
    'home.area.sport': 'Padėk organizuoti varžybas ir sporto šventes.',
    'home.allOpportunities': 'Visos veiklos',
    'home.how': 'Kaip tai veikia',
    'home.howLead': 'Trys žingsniai nuo idėjos iki patvirtintų valandų.',
    'home.step1.title': 'Prisijunk prie klasės',
    'home.step1.text': 'Įvesk kodą, kurį tau duos mokytojas.',
    'home.step2.title': 'Pasirink veiklą',
    'home.step2.text': 'Rask veiklą pagal rajoną ir sritį, užsiregistruok.',
    'home.step3.title': 'Gauk patvirtintas valandas',
    'home.step3.text':
      'Po veiklos organizacija patvirtina valandas, o mokytojas jas mato vienoje vietoje.',
    'home.joinTitle': 'Prisijunkite prie Voluntis',
    'home.joinLead':
      'Esate mokykla ar organizacija? Skelbkite veiklas mokiniams arba matykite visos klasės valandas vienoje vietoje. Parašykite mums.',
    'contact.email': 'El. paštas',
    'contact.message': 'Žinutė',
    'contact.send': 'Siųsti',
    'contact.errorEmail': 'Įrašyk teisingą el. pašto adresą, pvz. vardas@gmail.com.',
    'contact.errorMessage': 'Parašyk žinutę (bent 10 simbolių).',
    'ask.title': 'Užduoti klausimą',
    'ask.text': 'Parašyk savo el. paštą ir klausimą. Atsakymą atsiųsime el. paštu.',
    'ask.sending': 'Siunčiama…',
    'ask.sent': 'Ačiū! Klausimą gavome. Atsakymą atsiųsime el. paštu.',
    'ask.tooMany': 'Išsiuntei daug žinučių iš eilės. Pabandyk po kelių minučių.',
    'ask.failed': 'Kažkas nepavyko. Pabandyk dar kartą vėliau.',
    'ask.textYou': 'Parašykite savo el. paštą ir klausimą. Atsakymą atsiųsime el. paštu.',
    'ask.sentYou': 'Ačiū! Klausimą gavome. Atsakymą atsiųsime el. paštu.',
    'ask.tooManyYou': 'Išsiuntėte daug žinučių iš eilės. Pabandykite po kelių minučių.',
    'ask.failedYou': 'Kažkas nepavyko. Pabandykite dar kartą vėliau.',
    'contact.errorEmailYou': 'Įrašykite teisingą el. pašto adresą, pvz. vardas@mokykla.lt.',
    'contact.errorMessageYou': 'Parašykite žinutę (bent 10 simbolių).',
    'footer.mapData': 'Žemėlapio duomenys © OpenStreetMap bendraautoriai',
    'filters.searchPlaceholder': 'Pvz. vaikai, parkas…',
    'filters.district': 'Rajonas',
    'privacy.title': 'Privatumas ir BDAR',
    'privacy.lead':
      'Platformą naudoja nepilnamečiai, todėl renkame tik būtinus duomenis ir juos saugome atsakingai.',
    'privacy.p1':
      'Renkame tik tai, ko reikia valandoms apskaityti: vardą, klasę, veiklas ir valandas.',
    'privacy.p2':
      'Mokinio duomenis mato tik jo mokytojas ir organizacija, kurios veikloje jis dalyvavo.',
    'privacy.p3': 'Duomenys ištrinami pasibaigus mokslo metams arba paprašius.',
    'privacy.p4':
      'Jaunesniam nei 14 metų mokiniui sutikimą duoda tėvai el. laišku. Klasės mokytojas mato, kokiu adresu atėjo sutikimas, ir gali jį panaikinti, jei adresas atrodo ne tėvų. Į veiklas toks mokinys užsirašo tik būdamas patvirtinto mokytojo klasėje.',
    'privacy.draft':
      'Tai juodraštis. Prieš paleidžiant platformą tekstą turi peržiūrėti duomenų apsaugos specialistas.',
  },
  en: {
    'nav.home': 'Home',
    'nav.opportunities': 'Activities',
    'nav.students': 'Students',
    'nav.teachers': 'Teachers',
    'nav.organizations': 'Organisations',
    'nav.privacy': 'Privacy',
    skip: 'Skip to content',
    footer: 'Voluntis – civic and social activities for Vilnius schools.',
    'nav.schools': 'Schools',
    'nav.map': 'Map',
    'nav.main': 'Main menu',
    'nav.legal': 'Legal information',
    'nav.menu': 'Menu',
    'nav.area': 'Section menu',
    'nav.profile': 'My profile',
    'nav.dashboard': 'Dashboard',
    'nav.controlPanel': 'Dashboard',
    'nav.adminPanel': 'Admin dashboard',
    'nav.adminPanelShort': 'Admin',
    'nav.toSite': 'Main site',
    'nav.backToTop': 'Back to top',
    'nav.newActivity': 'New activity',
    'nav.confirmHours': 'Confirm hours',
    'nav.volunteers': 'Volunteers',
    'nav.classes': 'Classes',
    'nav.schoolActivities': 'School activities',
    'nav.howItWorks': 'How it works',
    'form.errorEmail': 'Please enter a valid email address, e.g. name@school.lt.',
    'form.sent':
      'Thank you! Sending messages is still being built, so this message has not been sent anywhere yet.',
    'demo.note': 'Sample data',
    'demo.local': 'This is an example: changes are not saved anywhere yet.',
    'common.close': 'Close',
    'logo.label': 'Voluntis home',
    'home.title': 'Find volunteering in your district',
    'home.lead':
      'Pick a district on the map and see where you can help close to home. Verified organisations confirm the hours you complete.',
    'home.cta': 'Find activities nearby',
    'studentMap.eyebrow': 'For Vilnius students in grades 5–12',
    'home.city.eyebrow': 'Civic and social activities in Vilnius',
    'home.city.label': 'Map of Vilnius: a tilted 3D model of the city. Data: OpenStreetMap.',
    'home.city.lead':
      'See where you can help close to home. Verified organisations confirm the hours you complete.',
    'home.city.loading': 'Loading the map of Vilnius…',
    'home.city.error': 'The map could not be shown.',
    'home.city.noWebgl': 'This browser cannot show the 3D map.',
    'home.city.credit': '© OpenStreetMap contributors',
    'home.mapLabel': 'Map of Vilnius districts. Choose a district.',
    'home.picked': 'Selected district',
    'home.pickPrompt': 'Choose a district',
    'home.pickHint': 'Tap the map to see activities near you.',
    'home.upcoming': 'Upcoming activities',
    'home.showActivities': 'Show activities',
    'home.mapCredit': 'District borders: © OpenStreetMap contributors.',
    'home.count.one': 'activity',
    'home.count.few': 'activities',
    'home.count.other': 'activities',
    'home.districtEmpty':
      'No activities in this district yet. Pick another district or browse all activities.',
    'home.noneYet':
      'No activities yet. Organisations will post them soon – new activities will appear on the map.',
    'home.more': 'Details',
    'home.moreLabel': 'More about the activity',
    'home.place': 'Vilnius',
    'home.hoursShort': 'h',
    'home.searchTitle': 'Search for what interests you',
    'home.searchLead':
      'Type what you want to do: animals, children, sport or parks. Search all of Vilnius or just your district.',
    'home.searchWhat': 'What do you want to do?',
    'home.searchAll': 'All of Vilnius',
    'home.searchButton': 'Search',
    'home.slogan': '“Small deeds close to home change all of Vilnius.”',
    'home.areasTitle': 'Where you can help',
    'home.area.social': 'Help older people, food banks and families who need support.',
    'home.area.animals': 'Walk shelter dogs and help look after animals.',
    'home.area.education': 'Help children with homework and run activities.',
    'home.area.environment': 'Clean up parks, plant trees and join clean-up days.',
    'home.area.culture': 'Welcome museum visitors and help at events.',
    'home.area.sport': 'Help organise competitions and sports days.',
    'home.allOpportunities': 'All activities',
    'home.how': 'How it works',
    'home.howLead': 'Three steps from an idea to confirmed hours.',
    'home.step1.title': 'Join your class',
    'home.step1.text': 'Enter the code your teacher gives you.',
    'home.step2.title': 'Pick an activity',
    'home.step2.text': 'Find an activity by district and area, and sign up.',
    'home.step3.title': 'Get your hours confirmed',
    'home.step3.text':
      'After the activity, the organisation confirms your hours and your teacher sees them in one place.',
    'home.joinTitle': 'Join Voluntis',
    'home.joinLead':
      'Are you a school or an organisation? Post activities for students or see your whole class’s hours in one place. Write to us.',
    'contact.email': 'Email',
    'contact.message': 'Message',
    'contact.send': 'Send',
    'contact.errorEmail': 'Please enter a valid email address, e.g. name@gmail.com.',
    'contact.errorMessage': 'Please write a message (at least 10 characters).',
    'ask.title': 'Ask a question',
    'ask.text': 'Write your email and your question. We will send the answer by email.',
    'ask.sending': 'Sending…',
    'ask.sent': 'Thank you! We got your question and will answer by email.',
    'ask.tooMany': 'You sent many messages in a row. Please try again in a few minutes.',
    'ask.failed': 'Something went wrong. Please try again later.',
    'ask.textYou': 'Write your email and your question. We will send the answer by email.',
    'ask.sentYou': 'Thank you! We got your question and will answer by email.',
    'ask.tooManyYou': 'You sent many messages in a row. Please try again in a few minutes.',
    'ask.failedYou': 'Something went wrong. Please try again later.',
    'contact.errorEmailYou': 'Please enter a valid email address, e.g. name@school.lt.',
    'contact.errorMessageYou': 'Please write a message (at least 10 characters).',
    'footer.mapData': 'Map data © OpenStreetMap contributors',
    'filters.searchPlaceholder': 'e.g. children, park…',
    'filters.district': 'District',
    'privacy.title': 'Privacy and GDPR',
    'privacy.lead':
      'The platform is used by minors, so we collect only what is necessary and keep it safe.',
    'privacy.p1': 'We collect only what hour tracking needs: name, class, activities and hours.',
    'privacy.p2':
      "A student's data is visible only to their teacher and to organisations whose activity they joined.",
    'privacy.p3': 'Data is deleted at the end of the school year or on request.',
    'privacy.p4':
      'For students under 14, parents give consent by email. The class teacher sees which address the consent came from and can revoke it if it does not look like a parent’s. Such a student can sign up for activities only once they are in an approved teacher’s class.',
    'privacy.draft': 'This is a draft. A data protection specialist must review it before launch.',
  },
};

// Puslapių tekstai laikomi atskiruose failuose (src/js/messages/), čia sujungiami į vieną vietą.
for (const part of [
  home,
  schools,
  teachers,
  students,
  orgs,
  activities,
  register,
  auth,
  student,
  organization,
  teacher,
  teacherGuide,
  admin,
  settings,
  consent,
  signup,
  studentMap,
]) {
  Object.assign(messages.lt, part.lt);
  Object.assign(messages.en, part.en);
}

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

/**
 * Skaičius su teisinga žodžio forma, pvz. „1 veikla“, „3 veiklos“, „12 veiklų“.
 * Lietuvių kalbos taisykles žino naršyklė (Intl.PluralRules), mes tik parenkame raktą.
 */
export function countText(n, baseKey, lang = getLang()) {
  const rule = new Intl.PluralRules(lang === 'en' ? 'en' : 'lt').select(n);
  const form = rule === 'one' || rule === 'few' ? rule : 'other';
  return `${n} ${t(`${baseKey}.${form}`, lang)}`;
}
