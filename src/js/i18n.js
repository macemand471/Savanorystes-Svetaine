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
    'nav.schools': 'Mokykloms',
    'nav.map': 'Žemėlapis',
    'nav.main': 'Pagrindinis meniu',
    'nav.legal': 'Teisinė informacija',
    'logo.label': 'Voluntis pradžia',
    'home.eyebrow': '5–12 klasių Vilniaus mokiniams',
    'home.title': 'Rask savanorystę savo rajone',
    'home.lead':
      'Pasirink seniūniją žemėlapyje ir pamatyk, kur netoli namų gali padėti. Atidirbtas valandas patvirtina patikrintos organizacijos.',
    'home.cta': 'Rasti veiklą rajone',
    'home.mapLabel': 'Vilniaus seniūnijų žemėlapis. Pasirink seniūniją.',
    'home.mapHint': 'Paspausk kitą seniūniją žemėlapyje, kad pakeistum.',
    'home.picked': 'Pasirinkta seniūnija',
    'home.mapSwipe': 'Žemėlapį gali pastumti į šonus.',
    'home.showActivities': 'Rodyti veiklas',
    'home.mapCredit': 'Seniūnijų ribos: © OpenStreetMap bendraautoriai.',
    'home.count.one': 'veikla',
    'home.count.few': 'veiklos',
    'home.count.other': 'veiklų',
    'home.districtEmpty':
      'Šioje seniūnijoje veiklų kol kas nėra. Pasirink kitą seniūniją arba peržiūrėk visas veiklas.',
    'home.more': 'Plačiau',
    'home.moreLabel': 'Plačiau apie veiklą',
    'home.place': 'Vilnius',
    'home.hoursShort': 'val.',
    'home.searchTitle': 'Ieškok to, kas tau įdomu',
    'home.searchLead':
      'Įrašyk, ką nori veikti: gyvūnai, vaikai, sportas ar parkai. Ieškok visame Vilniuje arba savo seniūnijoje.',
    'home.searchWhat': 'Ką nori veikti?',
    'home.searchAll': 'Visas Vilnius',
    'home.searchButton': 'Ieškoti',
    'home.slogan': '„Maži darbai šalia namų keičia visą miestą.“',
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
    'home.step2.text': 'Rask veiklą pagal seniūniją ir sritį, užsiregistruok.',
    'home.step3.title': 'Gauk patvirtintas valandas',
    'home.step3.text':
      'Po veiklos organizacija patvirtina valandas, o mokytojas jas mato vienoje vietoje.',
    'home.faqEyebrow': 'Dažni klausimai',
    'home.faqTitle': 'Turi klausimų?',
    'home.faq1.q': 'Kiek valandų man reikia surinkti?',
    'home.faq1.a':
      'Tai priklauso nuo tavo klasės ir mokyklos. Tikslų skaičių pasakys mokytojas, o Voluntis rodys, kiek jau surinkai.',
    'home.faq2.q': 'Kas patvirtina mano valandas?',
    'home.faq2.a':
      'Organizacija, kurios veikloje dalyvavai, arba tavo mokytojas, jei veiklą organizavo mokykla. Tvirtinti gali tik patikrintos organizacijos.',
    'home.faq3.q': 'Ar organizacijos patikrintos?',
    'home.faq3.a':
      'Taip. Prieš skelbdama veiklas, kiekviena organizacija pateikia savo duomenis, o mūsų komanda juos patikrina.',
    'home.faq4.q': 'Kokius mano duomenis renkate?',
    'home.faq4.a':
      'Tik tuos, kurių reikia valandoms skaičiuoti: vardą, pavardę, klasę ir el. paštą. Daugiau rasi puslapyje „Privatumas“.',
    'home.joinTitle': 'Prisijunkite prie Voluntis',
    'home.joinLead':
      'Esate mokykla ar organizacija? Skelbkite veiklas mokiniams arba matykite visos klasės valandas vienoje vietoje. Parašykite mums.',
    'contact.name': 'Vardas',
    'contact.email': 'El. paštas',
    'contact.message': 'Žinutė',
    'contact.send': 'Siųsti',
    'contact.errorName': 'Įrašykite vardą.',
    'contact.errorEmail': 'Įrašykite teisingą el. pašto adresą, pvz. vardas@mokykla.lt.',
    'contact.errorMessage': 'Parašykite žinutę (bent 10 simbolių).',
    'contact.notConnected':
      'Ačiū! Žinučių siuntimas dar kuriamas, todėl ši žinutė kol kas niekur neišsiųsta.',
    'footer.email': 'El. paštas',
    'footer.phone': 'Telefonas',
    'footer.social': 'Socialiniai tinklai',
    'footer.mapData': 'Žemėlapio duomenys © OpenStreetMap bendraautoriai',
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
    'nav.schools': 'For schools',
    'nav.map': 'Map',
    'nav.main': 'Main menu',
    'nav.legal': 'Legal information',
    'logo.label': 'Voluntis home',
    'home.eyebrow': 'For Vilnius students in grades 5–12',
    'home.title': 'Find volunteering in your district',
    'home.lead':
      'Pick a district on the map and see where you can help close to home. Verified organisations confirm the hours you complete.',
    'home.cta': 'Find activities nearby',
    'home.mapLabel': 'Map of Vilnius districts. Choose a district.',
    'home.mapHint': 'Tap another district on the map to change it.',
    'home.picked': 'Selected district',
    'home.mapSwipe': 'You can swipe the map sideways.',
    'home.showActivities': 'Show activities',
    'home.mapCredit': 'District borders: © OpenStreetMap contributors.',
    'home.count.one': 'activity',
    'home.count.few': 'activities',
    'home.count.other': 'activities',
    'home.districtEmpty':
      'No activities in this district yet. Pick another district or browse all activities.',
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
    'home.slogan': '“Small things done close to home change the whole city.”',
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
    'home.faqEyebrow': 'FAQ',
    'home.faqTitle': 'Got questions?',
    'home.faq1.q': 'How many hours do I need?',
    'home.faq1.a':
      'It depends on your class and school. Your teacher will tell you the exact number, and Voluntis shows how many you already have.',
    'home.faq2.q': 'Who confirms my hours?',
    'home.faq2.a':
      'The organisation whose activity you joined, or your teacher if the school ran the activity. Only verified organisations can confirm hours.',
    'home.faq3.q': 'Are the organisations verified?',
    'home.faq3.a':
      'Yes. Before posting activities, every organisation submits its details and our team checks them.',
    'home.faq4.q': 'What data do you collect about me?',
    'home.faq4.a':
      'Only what hour tracking needs: first name, last name, class and email. Read more on the Privacy page.',
    'home.joinTitle': 'Join Voluntis',
    'home.joinLead':
      'Are you a school or an organisation? Post activities for students or see your whole class’s hours in one place. Write to us.',
    'contact.name': 'Name',
    'contact.email': 'Email',
    'contact.message': 'Message',
    'contact.send': 'Send',
    'contact.errorName': 'Please enter your name.',
    'contact.errorEmail': 'Please enter a valid email address, e.g. name@school.lt.',
    'contact.errorMessage': 'Please write a message (at least 10 characters).',
    'contact.notConnected':
      'Thank you! Sending messages is still being built, so this message has not been sent anywhere yet.',
    'footer.email': 'Email',
    'footer.phone': 'Phone',
    'footer.social': 'Social media',
    'footer.mapData': 'Map data © OpenStreetMap contributors',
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

/**
 * Skaičius su teisinga žodžio forma, pvz. „1 veikla“, „3 veiklos“, „12 veiklų“.
 * Lietuvių kalbos taisykles žino naršyklė (Intl.PluralRules), mes tik parenkame raktą.
 */
export function countText(n, baseKey, lang = getLang()) {
  const rule = new Intl.PluralRules(lang === 'en' ? 'en' : 'lt').select(n);
  const form = rule === 'one' || rule === 'few' ? rule : 'other';
  return `${n} ${t(`${baseKey}.${form}`, lang)}`;
}
