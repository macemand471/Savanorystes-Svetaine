// Bendros visų puslapių dalys: viršus su meniu, apačia, kalbos perjungimas,
// dažnų klausimų blokas ir mažos pagalbinės funkcijos (el, icon, dialogai).
import { footerColumns, footerLegal } from '../data/footer.js';
import { fetchCurrentUser, homeFor, logOut } from './auth.js';
import { setupCookieNotice } from './cookieNotice.js';
import { showEmailBlock, showEmailNotice } from './emailNotice.js';
import { applyTranslations, getLang, setLang, t } from './i18n.js';
import { buildInstall } from './installApp.js';
import { enhanceSelects } from './select.js';
import '../styles/settings.css';
import { setupSessionCheck } from './sessionCheck.js';
import { buildSettings } from './settings.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Viešų puslapių meniu punktai. Jie paslėpti po mygtuku „Meniu“ dešinėje (visuose ekranuose),
 * o į pradžią (žemėlapį) veda logotipas. `page` – puslapio vardas, pagal kurį paryškiname aktyvų punktą. */
const NAV_LINKS = [
  { href: '/veiklos', key: 'nav.opportunities', page: 'veiklos' },
  { href: '/mokiniams', key: 'nav.students', page: 'mokiniams' },
  { href: '/mokykloms', key: 'nav.schools', page: 'mokykloms' },
  { href: '/mokytojams', key: 'nav.teachers', page: 'mokytojams' },
  { href: '/organizacijoms', key: 'nav.organizations', page: 'organizacijoms' },
];

/**
 * Mokinio erdvės meniu (puslapiai aplanke mokinys/). Čia TIK trys dalys:
 * veiklos, žemėlapis ir mokinio profilis su valandomis.
 */
const STUDENT_NAV_LINKS = [
  { href: '/mokinys/veiklos', key: 'nav.opportunities', page: 'veiklos' },
  { href: '/mokinys/zemelapis', key: 'nav.map', page: 'map' },
  { href: '/mokinys', key: 'nav.profile', page: 'profilis' },
];

/**
 * Organizacijos erdvės meniu (puslapiai aplanke organizacija/): skydelis, nauja veikla,
 * valandų tvirtinimas ir savanorių sąrašas.
 */
const ORG_NAV_LINKS = [
  { href: '/organizacija', key: 'nav.dashboard', page: 'skydelis' },
  { href: '/organizacija/nauja-veikla', key: 'nav.newActivity', page: 'nauja' },
  { href: '/organizacija/valandos', key: 'nav.confirmHours', page: 'valandos' },
  { href: '/organizacija/savanoriai', key: 'nav.volunteers', page: 'savanoriai' },
];

/**
 * Mokytojo erdvės meniu (puslapiai aplanke mokytojas/): klasės, mokyklos veiklos ir aprašymas.
 */
const TEACHER_NAV_LINKS = [
  { href: '/mokytojas', key: 'nav.classes', page: 'klases' },
  { href: '/mokytojas/veiklos', key: 'nav.schoolActivities', page: 'mokyklos-veiklos' },
  { href: '/mokytojas/apie', key: 'nav.howItWorks', page: 'apie' },
];

/**
 * Mokyklos erdvės meniu (puslapiai aplanke mokykla/): mokyklos klasės, veiklos tik jos mokiniams
 * ir analitika (visų klasių valandų suvestinė).
 * Puslapiai naudoja tuos pačius skriptus kaip mokytojo erdvė (teacher.js, teacherActivities.js).
 */
const SCHOOL_NAV_LINKS = [
  { href: '/mokykla', key: 'nav.classes', page: 'klases' },
  { href: '/mokykla/veiklos', key: 'nav.schoolActivities', page: 'mokyklos-veiklos' },
  { href: '/mokykla/analitika', key: 'nav.analytics', page: 'analitika' },
];

/**
 * Administratoriaus erdvės meniu (admin/): skydelis, vartotojai, klausimai ir būsena.
 */
const ADMIN_NAV_LINKS = [
  { href: '/admin', key: 'nav.admin', page: 'admin' },
  { href: '/admin#vartotojai', key: 'nav.users', page: 'vartotojai' },
  { href: '/admin#klausimai', key: 'nav.questions', page: 'klausimai' },
  { href: '/admin#busena', key: 'nav.status', page: 'busena' },
];

/**
 * Uždaros erdvės: kokia rolė gali jas matyti, kur veda logotipas ir koks meniu.
 * Puslapis pažymimas <body data-area="student">, "organization", "teacher", "school" arba "admin".
 * Administratorius (komanda) gali atidaryti kiekvieną erdvę (žr. areaRedirect).
 */
const AREAS = {
  student: { role: 'student', home: '/mokinys', links: STUDENT_NAV_LINKS },
  organization: { role: 'organization', home: '/organizacija', links: ORG_NAV_LINKS },
  teacher: { role: 'teacher', home: '/mokytojas', links: TEACHER_NAV_LINKS },
  school: { role: 'school', home: '/mokykla', links: SCHOOL_NAV_LINKS },
  admin: { role: 'admin', home: '/admin', links: ADMIN_NAV_LINKS },
};

/** Paskutinis kiekvienos erdvės meniu punktas. Pagrindinis čia nenukreipia atgal (žr. homeRedirect). */
const MAIN_PAGE_LINK = { href: '/', key: 'nav.mainPage', page: 'pagrindinis' };

/** Kurios erdvės puslapis tai yra (AREAS įrašas) arba null, jei paprastas viešas puslapis. */
function currentArea(doc = document) {
  return AREAS[currentAreaKey(doc)] ?? null;
}

/** Erdvės raktas iš <body data-area="..."> ('student', 'admin' ...) arba undefined. */
function currentAreaKey(doc = document) {
  return doc.body?.dataset.area;
}

/** Ar šis puslapis yra mokyklos erdvėje (<body data-area="school">). Ten veikia mokytojo erdvės skriptai. */
export function isSchoolArea(doc = document) {
  return doc.body?.dataset.area === 'school';
}

/** Ar šis puslapis yra mokinio erdvėje (<body data-area="student">). */
export function isStudentArea(doc = document) {
  return doc.body?.dataset.area === 'student';
}

/**
 * Kur nukreipti, jei į uždarą erdvę užeina ne tos rolės vartotojas.
 * Neprisijungęs – į prisijungimą (po jo grįš atgal), kita rolė – į pradžią.
 * Administratorius gali likti bet kurioje erdvėje (kad matytų, ką mato kiti).
 * Grąžina null, jei vartotojas gali likti.
 * Tai tik sąsaja: duomenis serveris turės saugoti pats (require_role(...)).
 */
export function areaRedirect(user, currentPath, role) {
  if (!user) return `/prisijungti?next=${encodeURIComponent(currentPath)}`;
  if (user.role !== role && user.role !== 'admin') return '/';
  return null;
}

/**
 * Kur nukreipti, jei į mokinio erdvę užeina ne mokinys.
 * Neprisijungęs – į prisijungimą (po jo grįš atgal), kita rolė – į pradžią.
 * Grąžina null, jei mokinys gali likti.
 * Tai tik sąsaja: mokinio duomenis serveris turės saugoti pats (require_role('student')).
 */
export function studentAreaRedirect(user, currentPath) {
  return areaRedirect(user, currentPath, 'student');
}

/** Sukuria HTML elementą. Tekstas visada per textContent, kad nebūtų vykdomas kaip HTML. */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// SVG ikonų piešiniai (24×24). Vienoje vietoje, kad visur atrodytų vienodai.
const ICONS = {
  place: [
    ['path', { d: 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z' }],
    ['circle', { cx: 12, cy: 10, r: 2.4 }],
  ],
  time: [
    ['circle', { cx: 12, cy: 12, r: 8 }],
    ['path', { d: 'M12 8v4l3 2' }],
  ],
  check: [['path', { d: 'M5 12.5l4.5 4.5L19 7.5' }]],
  chevron: [['path', { d: 'M7 10l5 5 5-5' }]],
  cross: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  bookmark: [['path', { d: 'M7 4h10v16l-5-4-5 4z' }]],
  download: [['path', { d: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14' }]],
  share: [
    ['circle', { cx: 17.5, cy: 5.5, r: 2.5 }],
    ['circle', { cx: 6.5, cy: 12, r: 2.5 }],
    ['circle', { cx: 17.5, cy: 18.5, r: 2.5 }],
    ['path', { d: 'M8.7 10.7l6.6-3.9M8.7 13.3l6.6 3.9' }],
  ],
  // Vidurinė linija atskira, kad užvedus pelę ją būtų galima sutrumpinti (žr. .h-menu-mid CSS)
  menu: [
    ['path', { d: 'M4 7h16M4 17h16' }],
    ['path', { d: 'M4 12h16', class: 'h-menu-mid' }],
  ],
  people: [
    ['circle', { cx: 9, cy: 8, r: 3.2 }],
    [
      'path',
      {
        d: 'M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.8.6 3 2.2 3.5 4.7',
      },
    ],
  ],
  search: [
    ['circle', { cx: 11, cy: 11, r: 6.5 }],
    ['path', { d: 'M16 16l4.5 4.5' }],
  ],
  filter: [['path', { d: 'M4 6h16M7 12h10M10 18h4' }]],
  // Registracijos rolės
  student: [
    ['path', { d: 'M3 9l9-4.5L21 9l-9 4.5z' }],
    ['path', { d: 'M7 11v4.5c1.4 1.3 3 2 5 2s3.6-.7 5-2V11M21 9v5' }],
  ],
  teacher: [
    [
      'path',
      {
        d: 'M4 5.5h6.5a2 2 0 0 1 1.5.7 2 2 0 0 1 1.5-.7H20v12.5h-6.5a1.5 1.5 0 0 0-1.5 1.5 1.5 1.5 0 0 0-1.5-1.5H4z',
      },
    ],
    ['path', { d: 'M12 6.2v13.3' }],
  ],
  organization: [
    [
      'path',
      {
        d: 'M12 19.5s-7.5-4.4-7.5-9.8A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.5c0 5.4-7.5 9.8-7.5 9.8z',
      },
    ],
  ],
  school: [
    ['path', { d: 'M3.5 20h17M5 20V10l7-4.5 7 4.5v10' }],
    ['path', { d: 'M10 20v-4.5h4V20M12 10.5h.01' }],
  ],
  user: [
    ['circle', { cx: 12, cy: 8.5, r: 3.5 }],
    ['path', { d: 'M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6' }],
  ],
  verified: [
    ['circle', { cx: 12, cy: 12, r: 9, class: 'i-fill' }],
    ['path', { d: 'M8 12.3l2.7 2.7L16 9.7', class: 'i-on-fill' }],
  ],
  info: [
    ['circle', { cx: 12, cy: 12, r: 9 }],
    ['path', { d: 'M12 11v5M12 7.6v.1' }],
  ],
  // Veiklų sritys (veiklų puslapio filtras)
  'area-social': [
    [
      'path',
      { d: 'M12 20s-7-4.4-7-9.5A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.5C19 15.6 12 20 12 20z' },
    ],
  ],
  'area-animals': [
    ['circle', { cx: 7, cy: 9, r: 1.8 }],
    ['circle', { cx: 12, cy: 6.5, r: 1.8 }],
    ['circle', { cx: 17, cy: 9, r: 1.8 }],
    ['path', { d: 'M8.5 17c0-2.5 1.6-4.5 3.5-4.5s3.5 2 3.5 4.5c0 1.5-1.5 2-3.5 2s-3.5-.5-3.5-2z' }],
  ],
  'area-education': [
    ['path', { d: 'M4 6.5C6.5 5 9.5 5 12 6.5V19c-2.5-1.5-5.5-1.5-8 0z' }],
    ['path', { d: 'M20 6.5C17.5 5 14.5 5 12 6.5V19c2.5-1.5 5.5-1.5 8 0z' }],
  ],
  'area-environment': [
    ['path', { d: 'M5 19c0-8 5-13 14-14-1 9-6 14-14 14z' }],
    ['path', { d: 'M5 19l7-7' }],
  ],
  'area-culture': [
    [
      'path',
      {
        d: 'M12 4a8 8 0 1 0 0 16c1.2 0 1.6-1 1-2-.7-1.2.2-2.5 1.5-2.5H17a3 3 0 0 0 3-3C20 7.4 16.4 4 12 4z',
      },
    ],
    ['circle', { cx: 8, cy: 11, r: 1 }],
    ['circle', { cx: 11, cy: 7.8, r: 1 }],
    ['circle', { cx: 15.5, cy: 8.5, r: 1 }],
  ],
  'area-sport': [
    ['circle', { cx: 12, cy: 12, r: 8 }],
    [
      'path',
      { d: 'M4.5 9.5c3 1 5 3.5 5.5 10.3M19.5 9.5c-3 1-5 3.5-5.5 10.3M8 4.9c2.5 2 5.5 2 8 0' },
    ],
  ],
};

/** Maža SVG ikona. Ekrano skaitytuvai jos neskaito (aria-hidden). */
export function icon(kind, className = 'h-icon') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of ICONS[kind] ?? []) {
    const shape = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) shape.setAttribute(key, value);
    svg.append(shape);
  }
  return svg;
}

/**
 * Ar viršus dar yra virš žemėlapio? Taip, kol žemėlapio bloko apačia žemiau viršaus apačios.
 * `mapBottom` – žemėlapio apačia nuo ekrano viršaus, `headerHeight` – viršaus aukštis (px).
 */
export function isHeaderOverMap(mapBottom, headerHeight) {
  return mapBottom > headerHeight;
}

/**
 * Kai puslapis pasislenka žemyn, viršui uždeda klasę .is-scrolled (atsiranda linija po juo).
 * Pagrindiniame puslapyje, kol viršus yra virš žemėlapio, jis gauna klasę .is-over-map
 * (permatomas fonas); nuslinkus žemiau žemėlapio vėl tampa įprastas.
 */
/**
 * Kiek viršaus fonas turi būti ryškus virš žemėlapio: 0 – visai permatomas, 1 – tamsus.
 * Fonas pradeda ryškėti tik tada, kai nuslinkta `start` (pvz. 80 %) žemėlapio.
 * `covered` – kokia žemėlapio dalis jau nuslinkta po viršumi (0–1).
 */
export function headerFade(covered, start = 0.8) {
  const fade = (covered - start) / (1 - start);
  return Math.min(1, Math.max(0, fade));
}

/** Kiek viršaus fonas ryškus dabar (0–1), pagal tai, kiek žemėlapio nuslinkta po viršumi. */
function currentMapFade(map, header) {
  const rect = map.getBoundingClientRect();
  const covered = (header.offsetHeight - rect.top) / rect.height;
  return headerFade(covered);
}

function watchHeaderScroll(header) {
  const map = document.querySelector('[data-city]');
  const update = () => {
    header.classList.toggle('is-scrolled', globalThis.scrollY > 4);
    if (map) {
      const rect = map.getBoundingClientRect();
      const over = isHeaderOverMap(rect.bottom, header.offsetHeight);
      header.classList.toggle('is-over-map', over);
      header.style.setProperty('--map-fade', currentMapFade(map, header).toFixed(3));
    }
  };
  // Žemėlapis pakišamas po viršumi tiksliai per viršaus aukštį (CSS kintamasis --header-height).
  // Matuojame tik pradžioje ir pakeitus lango dydį, kad atidarytas meniu žemėlapio nepastumtų.
  const measure = () => {
    if (map)
      document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
    update();
  };
  globalThis.addEventListener('scroll', update, { passive: true });
  globalThis.addEventListener('resize', measure);
  globalThis.addEventListener('load', measure);
  measure();
}

/** Piešia viršų: logotipas, meniu (telefone – po mygtuku „Meniu“) ir kalbos mygtukas. */
function buildHeader(header, activePage) {
  const area = currentArea();
  // Visuose puslapiuose meniu – šoninis skydelis po mygtuku „Meniu“ dešinėje (h-header--menu).
  // Erdvėse (mokinio, mokytojo...) kompiuteryje erdvės punktai dar matomi ir viršuje (žr. areaLinks).
  header.className = 'h-header h-header--menu';
  const inner = el('div', 'h-wrap h-header-inner');

  const logo = el('a', 'h-logo');
  logo.href = area ? area.home : '/';
  logo.dataset.i18nLabel = 'logo.label';
  // Tikra „i“, ne „ı“: matomas žodis turi sutapti su pavadinimu „Voluntis pradžia“ (WCAG 2.5.3).
  // Tašką nukerpa CSS (.h-logo-stem), vietoj jo – lapeliai.
  const leafI = el('span', 'h-logo-i');
  leafI.append(el('span', 'h-logo-stem', 'i'));
  logo.append(el('span', 'h-logo-v', 'v'), 'olunt', leafI, 's');

  const nav = el('nav', 'h-nav');
  nav.id = 'meniu';
  nav.dataset.i18nLabel = 'nav.main';
  for (const link of area ? [...area.links, MAIN_PAGE_LINK] : NAV_LINKS) {
    const a = el('a');
    a.href = link.href;
    const text = el('span');
    text.dataset.i18n = link.key;
    a.append(text);
    if (link.page === activePage) a.setAttribute('aria-current', 'page');
    // „Veiklos“ – svarbiausias punktas, todėl išskirtas kita spalva
    if (link.page === 'veiklos') a.classList.add('h-nav-highlight');
    nav.append(a);
  }

  const tools = el('div', 'h-header-tools');

  const menu = el('button', 'h-menu-btn');
  menu.type = 'button';
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-controls', 'meniu');
  const menuText = el('span');
  menuText.dataset.i18n = 'nav.menu';
  menu.append(icon('menu', ''), menuText);
  // Paskyros mygtukai. Kompiuteryje – viršuje dešinėje, telefone – meniu punktai (žr. CSS).
  // data-auth="guest" rodomi neprisijungusiems, data-auth="user" – prisijungusiems (žr. showAccount).
  const login = headerButton('a', 'nav.login', 'guest', activePage === 'prisijungti');
  login.classList.add('h-btn-line');
  login.href = '/prisijungti';
  addLeaf(login);
  const register = headerButton('a', 'nav.register', 'guest', activePage === 'registracija');
  register.classList.add('h-btn-dark');
  register.href = '/registracija';
  addLeaf(register);

  const account = el('span', 'h-header-user h-header-cta');
  account.dataset.auth = 'user';
  account.hidden = true;
  const accountLabel = el('span', 'h-sr');
  accountLabel.dataset.i18n = 'nav.account';
  account.append(icon('user', 'h-icon'), accountLabel, ' ', userName());
  const logout = headerButton('button', 'nav.logout', 'user');
  logout.classList.add('h-btn-line');
  logout.type = 'button';
  logout.dataset.logout = '';

  // „Valdymo skydelis“ – tik viešuose puslapiuose (erdvėse į pagrindinį veda meniu punktas).
  // Adresą nustato showAccount, kai žinome, kas prisijungęs.
  const areaSwitch = headerButton('a', 'nav.controlPanel', 'user');
  areaSwitch.classList.add('h-btn-line');
  areaSwitch.dataset.areaSwitch = '';

  // „Administratoriaus skydelis“ – tik administratoriui, kad iš bet kurios erdvės grįžtų į /admin.
  // Viršuje trumpesnis tekstas, kad siauresniame kompiuterio ekrane tilptų kalbos mygtukas.
  const adminLink = headerButton('a', 'nav.adminPanelShort', 'user');
  adminLink.classList.add('h-btn-yellow');
  adminLink.href = '/admin';
  adminLink.dataset.adminLink = '';

  nav.append(
    navItem('a', 'nav.login', 'guest', '/prisijungti', activePage === 'prisijungti'),
    navItem('a', 'nav.register', 'guest', '/registracija', activePage === 'registracija'),
    accountNavItem(),
    adminNavItem(),
    areaSwitchNavItem(),
    navItem('button', 'nav.logout', 'user'),
  );

  // Mygtukas „Parsisiųsti Voluntis“ ir nustatymai (kalba) – meniu skydelio apačioje.
  const settings = buildSettings();
  nav.append(buildInstall(icon('download')), settings);

  tools.append(login, register, adminLink, areaSwitch, account, logout, menu);
  inner.append(logo);
  if (area) inner.append(areaLinks(area, activePage));
  inner.append(nav, tools);
  header.replaceChildren(inner);
  setupMenu(header, nav, menu);
  watchHeaderScroll(header);
  setupLogout(header);
}

/**
 * Erdvės punktai (pvz. „Klasės“, „Mokyklos veiklos“) viršuje – matomi tik plačiame ekrane.
 * Telefone tie patys punktai yra meniu skydelyje.
 */
function areaLinks(area, activePage) {
  const links = el('nav', 'h-area-links');
  links.dataset.i18nLabel = 'nav.area';
  for (const link of area.links) {
    const a = el('a');
    a.href = link.href;
    const text = el('span');
    text.dataset.i18n = link.key;
    a.append(text);
    if (link.page === activePage) a.setAttribute('aria-current', 'page');
    links.append(a);
  }
  return links;
}

/**
 * Mygtuko „Meniu“ elgesys: meniu išslenka iš dešinės kaip šoninis skydelis,
 * fonas už jo patamsėja ir susilieja, viršuje – uždarymo mygtukas (X), puslapis neslenka.
 * Grąžina funkciją, kuri meniu uždaro.
 */
/**
 * Užrakina puslapio slinkimą, kol meniu atidarytas.
 * Dingus slinkties juostai (Windows ji apie 15 px pločio), puslapis paplatėtų ir „šoktelėtų“,
 * o žemėlapis persipieštų. Todėl juostos vietą užpildome tokiu pat tarpu (--h-scrollbar, žr. base.css).
 */
function lockPageScroll() {
  const root = document.documentElement;
  if (root.classList.contains('h-menu-locked')) return;
  const scrollbar = globalThis.innerWidth - root.clientWidth;
  root.style.setProperty('--h-scrollbar', `${scrollbar}px`);
  root.classList.add('h-menu-locked');
}

function setupMenu(header, nav, menu) {
  let unlockTimer = 0;
  nav.classList.add('h-drawer');
  // Skydelio viršus: pavadinimas „Meniu“ ir apvalus X mygtukas
  const top = el('div', 'h-drawer-top');
  const title = el('span', 'h-drawer-title');
  title.dataset.i18n = 'nav.menu';
  const close = el('button', 'h-drawer-close');
  close.type = 'button';
  close.dataset.i18nLabel = 'common.close';
  close.append(icon('cross', ''));
  top.append(title, close);
  nav.prepend(top);
  // Nematomas sluoksnis už skydelio; paspaudus jį meniu užsidaro
  const backdrop = el('div', 'h-drawer-backdrop');
  backdrop.setAttribute('aria-hidden', 'true');
  header.append(backdrop);
  const resetMarker = setupNavMarker(nav, top);
  staggerDrawerItems(nav, top);

  const isOpen = () => nav.classList.contains('is-open');
  const setOpen = (open, { focusButton = false } = {}) => {
    nav.classList.toggle('is-open', open);
    menu.setAttribute('aria-expanded', String(open));
    backdrop.classList.toggle('is-open', open);
    // Puslapis neslenka, o viršus netenka backdrop-filter (kitaip skydelis liktų jo ribose).
    // Uždarant klasę nuimame tik pasibaigus animacijai (0,55 s), kad skydelis nesusitrauktų.
    clearTimeout(unlockTimer);
    if (open) {
      placeMenuCircle(nav, menu);
      lockPageScroll();
      resetMarker(); // geltonas žymeklis – ant dabartinio puslapio punkto
    } else
      unlockTimer = setTimeout(
        () => document.documentElement.classList.remove('h-menu-locked'),
        600,
      );
    if (open) close.focus();
    else if (focusButton) menu.focus();
  };

  menu.addEventListener('click', () => setOpen(!isOpen()));
  close.addEventListener('click', () => setOpen(false, { focusButton: true }));
  backdrop.addEventListener('click', () => setOpen(false));
  // Paspaudus nuorodą meniu užsidaro.
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (!isOpen()) return;
    // Escape uždaro meniu ir grąžina fokusą į mygtuką „Meniu“.
    if (event.key === 'Escape') setOpen(false, { focusButton: true });
    // Skydelyje Tab sukasi tik po jo mygtukus ir nuorodas (neišeina į paslėptą puslapį).
    if (event.key === 'Tab') keepFocusInside(nav, event);
  });
  return () => {
    if (isOpen()) setOpen(false);
  };
}

/**
 * Geltonas žymeklis meniu skydelyje: vienas elementas, kuris nuslysta po punktu,
 * ant kurio užvesta pelė arba yra klaviatūros fokusas, ir prisitaiko prie jo dydžio.
 * Kai pelė palieka punktus, žymeklis grįžta ant dabartinio puslapio punkto
 * (jei jo meniu nėra – ant išskirtojo „Veiklos“). Grąžina funkciją, kuri žymeklį grąžina be animacijos.
 */
function setupNavMarker(nav, top) {
  const links = [...nav.querySelectorAll(':scope > a:not(.h-nav-mobile)')];
  const marker = el('div', 'h-nav-marker');
  marker.setAttribute('aria-hidden', 'true'); // tik puošmena
  top.after(marker);
  let marked = null;
  let leaveTimer = 0;

  const homeLink = () =>
    links.find((a) => a.getAttribute('aria-current') === 'page') ??
    links.find((a) => a.classList.contains('h-nav-highlight')) ??
    null;

  const moveTo = (link) => {
    clearTimeout(leaveTimer);
    marked = link;
    for (const a of links) a.classList.toggle('is-marked', a === link);
    marker.classList.toggle('is-visible', Boolean(link));
    if (!link) return;
    // offsetLeft / offsetTop – nuo skydelio krašto, be įslydimo animacijos poslinkio
    marker.style.width = `${link.offsetWidth}px`;
    marker.style.height = `${link.offsetHeight}px`;
    marker.style.transform = `translate(${link.offsetLeft}px, ${link.offsetTop}px)`;
    marker.style.setProperty('--i', link.style.getPropertyValue('--i') || '0');
  };

  // Tarp punktų yra mažas tarpas, todėl grįžtame tik po akimirkos – jei pelė neužėjo ant kito.
  const goHomeSoon = () => {
    clearTimeout(leaveTimer);
    leaveTimer = setTimeout(() => moveTo(homeLink()), 80);
  };

  for (const link of links) {
    link.addEventListener('pointerenter', () => moveTo(link));
    link.addEventListener('pointerleave', goHomeSoon);
    link.addEventListener('focus', () => moveTo(link));
    link.addEventListener('blur', goHomeSoon);
  }
  // Pakeitus kalbą punktų plotis pasikeičia: žymeklį pritaikome, kai nauji tekstai jau įrašyti.
  document.addEventListener('voluntis:lang', () => requestAnimationFrame(() => moveTo(marked)));
  globalThis.addEventListener('resize', () => moveTo(marked));

  return () => {
    marker.classList.add('no-anim');
    moveTo(homeLink());
    void marker.offsetWidth; // naršyklė pritaiko vietą be perėjimo
    marker.classList.remove('no-anim');
  };
}

/**
 * Skydelio punktams (be viršaus su X) suteikia eilės numerį --i:
 * atidarant meniu jie įslysta iš kairės po vieną (žr. base.css, h-nav-in).
 */
/**
 * Meniu skydelis atsiranda ratu iš mygtuko „Meniu“. Rato centras – mygtuko vidurys,
 * skaičiuojamas nuo skydelio kampo (CSS kintamieji --menu-x ir --menu-y, žr. base.css).
 */
function placeMenuCircle(nav, menu) {
  const button = menu.getBoundingClientRect();
  const panel = nav.getBoundingClientRect();
  nav.style.setProperty('--menu-x', `${button.left + button.width / 2 - panel.left}px`);
  nav.style.setProperty('--menu-y', `${button.top + button.height / 2 - panel.top}px`);
}

function staggerDrawerItems(nav, top) {
  const items = [...nav.children].filter(
    (node) => node !== top && !node.classList.contains('h-nav-marker'),
  );
  items.forEach((node, index) => node.style.setProperty('--i', String(index)));
}

/** Tab ant paskutinio elemento grįžta į pirmą (ir atvirkščiai su Shift+Tab). */
function keepFocusInside(container, event) {
  // Iš radijo mygtukų grupės (kalba) Tab pasiekia tik pažymėtąjį, todėl kitų nesiskaičiuojame.
  const items = [...container.querySelectorAll('a[href], button, input')].filter(
    (node) =>
      !node.hidden && node.offsetParent !== null && !(node.type === 'radio' && !node.checked),
  );
  if (items.length === 0) return;
  const first = items[0];
  const last = items.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Viršaus mygtukas kompiuteriui („Prisijungti“, „Registruotis“, „Atsijungti“). */
function headerButton(tag, key, auth, current = false) {
  const node = el(tag, 'h-btn h-btn-small h-header-cta');
  node.dataset.i18n = key;
  node.dataset.auth = auth;
  node.hidden = auth === 'user';
  if (current) node.setAttribute('aria-current', 'page');
  return node;
}

/**
 * Prideda mygtukui mažą lapelį, kuris išdygsta prieš tekstą užvedus pelę (žr. .h-btn-leafy CSS).
 * Tekstą perkeliame į atskirą <span>, nes vertimas (data-i18n) perrašo visą elemento turinį.
 */
function addLeaf(button) {
  const text = el('span');
  text.dataset.i18n = button.dataset.i18n;
  delete button.dataset.i18n;
  const leaf = el('span', 'h-btn-leaf');
  leaf.setAttribute('aria-hidden', 'true'); // tik puošmena
  button.classList.add('h-btn-leafy');
  button.append(leaf, text);
}

/** Tas pats telefono meniu punktas (kompiuteryje paslėptas). */
function navItem(tag, key, auth, href, current = false) {
  const node = el(tag, 'h-nav-mobile');
  const text = el('span');
  text.dataset.i18n = key;
  node.append(text);
  node.dataset.auth = auth;
  node.hidden = auth === 'user';
  if (tag === 'a') node.href = href;
  else {
    node.type = 'button';
    node.dataset.logout = '';
  }
  if (current) node.setAttribute('aria-current', 'page');
  return node;
}

/** Telefono meniu punktas „Valdymo skydelis“ (žr. updateAreaSwitch). */
function areaSwitchNavItem() {
  const node = navItem('a', 'nav.controlPanel', 'user', '/');
  node.dataset.areaSwitch = '';
  return node;
}

/** Telefono meniu punktas „Administratoriaus skydelis“ (žr. updateAdminLink). */
function adminNavItem() {
  const node = navItem('a', 'nav.adminPanel', 'user', '/admin');
  node.dataset.adminLink = '';
  return node;
}

/**
 * Ar rodyti „Administratoriaus skydelis“: tik administratoriui ir ne pačiame skydelyje.
 * `areaKey` – <body data-area> reikšmė (undefined viešuose puslapiuose).
 */
export function showAdminLink(user, areaKey) {
  return user?.role === 'admin' && areaKey !== 'admin';
}

function updateAdminLink(header, user) {
  const show = showAdminLink(user, currentAreaKey());
  for (const node of header.querySelectorAll('[data-admin-link]')) node.hidden = !show;
}

/**
 * Kur veda „Valdymo skydelis“ viešame puslapyje: į vartotojo erdvę. null – nuorodos nerodome
 * (erdvėje, neprisijungusiam arba vartotojui be savo erdvės).
 */
export function areaSwitchHref(user, inArea) {
  const home = homeFor(user);
  if (inArea || home === '/') return null;
  // Administratoriui viešuose puslapiuose jau rodomas „Administratoriaus skydelis“ (showAdminLink).
  if (user.role === 'admin') return null;
  return home;
}

function updateAreaSwitch(header, user) {
  const href = areaSwitchHref(user, Boolean(currentArea()));
  for (const node of header.querySelectorAll('[data-area-switch]')) {
    node.hidden = !href;
    if (href) node.href = href;
  }
}

/** Telefono meniu eilutė „Prisijungta kaip Vardas“. */
function accountNavItem() {
  const node = el('span', 'h-nav-mobile h-nav-user');
  node.dataset.auth = 'user';
  node.hidden = true;
  const label = el('span');
  label.dataset.i18n = 'nav.account';
  node.append(label, ' ', userName());
  return node;
}

function userName() {
  const name = el('strong');
  name.dataset.userName = '';
  return name;
}

/** „Atsijungti“: atjungia ir grąžina į pradžią. Dvigubas paspaudimas nieko nesugadina. */
function setupLogout(header) {
  for (const button of header.querySelectorAll('[data-logout]')) {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      button.disabled = true;
      if (await logOut()) globalThis.location.assign('/');
      else button.disabled = false;
    });
  }
}

let currentUser = null;

/**
 * Prisijungęs vartotojas arba null. Klausiame serverio vieną kartą puslapiui;
 * kiti puslapio skriptai gali naudoti tą patį atsakymą.
 */
export function getCurrentUser() {
  currentUser ??= fetchCurrentUser();
  return currentUser;
}

/** Jei vartotojas prisijungęs, viršuje vietoj „Prisijungti“ ir „Registruotis“ rodo jo vardą ir „Atsijungti“. */
export function showAccount(header, user) {
  for (const node of header.querySelectorAll('[data-auth]')) {
    node.hidden = node.dataset.auth !== (user ? 'user' : 'guest');
  }
  for (const node of header.querySelectorAll('[data-user-name]')) {
    node.textContent = user ? user.firstName : '';
  }
  updateAreaSwitch(header, user);
  updateAdminLink(header, user);
}

/**
 * Uždaros erdvės sargas: turinys (<main hidden>) parodomas tik tinkamos rolės vartotojui
 * (mokinio erdvėje – mokiniui, organizacijos – organizacijai), kitus nukreipiame.
 * location.replace – kad mygtukas „Atgal“ nesugrąžintų čia.
 */
async function guardArea(area) {
  const user = await getCurrentUser();
  const { pathname, search } = globalThis.location;
  const target = areaRedirect(user, pathname + search, area.role);
  if (target) {
    globalThis.location.replace(target);
    return false;
  }
  if (user.emailBlocked) {
    showEmailBlock(user); // naujas mokinys dar nepatvirtino el. pašto – erdvės nerodome
    return false;
  }
  document.querySelector('main').hidden = false;
  showEmailNotice(user);
  setupSessionCheck(() =>
    globalThis.location.replace(areaRedirect(null, pathname + search, area.role)),
  );
  scrollToHash();
  return true;
}

/**
 * Kol turinys paslėptas, naršyklė negali nuslinkti iki #skyriaus (pvz. /mokytojas#veiklos).
 * Todėl parodę turinį nuslenkame patys.
 */
function scrollToHash() {
  const id = decodeURIComponent(globalThis.location.hash.slice(1));
  const target = id && document.getElementById(id);
  if (target) target.scrollIntoView();
}

/** Vienas apačios punktas: nuoroda, jei yra `href`, kitaip paprastas tekstas. */
function footerItem({ key, text, href }) {
  const item = el(href ? 'a' : 'span', '', text ?? '');
  if (href) item.href = href;
  if (key) item.dataset.i18n = key;
  return item;
}

/**
 * Piešia apačią: keturi stulpeliai su nuorodomis, po jais teisinė informacija
 * ir autorių teisės. Tekstus išverčia applyTranslations (data-i18n).
 */
function buildFooter(footer, { mapCredit = false } = {}) {
  footer.className = 'h-footer';

  const columns = el('div', 'h-wrap h-footer-columns');
  for (const column of footerColumns) {
    const box = el('div', 'h-footer-column');
    const title = el('h2', 'h-footer-title');
    title.dataset.i18n = column.titleKey;
    const list = el('ul', 'h-footer-list');
    for (const item of column.items) {
      const li = el('li');
      li.append(footerItem(item));
      if (item.auth) {
        li.dataset.auth = item.auth;
        li.hidden = item.auth === 'user'; // kol nežinome, kas prisijungęs – kaip svečiui
      }
      list.append(li);
    }
    box.append(title, list);
    columns.append(box);
  }

  const legal = el('nav', 'h-wrap h-footer-legal');
  legal.dataset.i18nLabel = 'nav.legal';
  const legalList = el('ul');
  const legalItems = mapCredit ? [...footerLegal, { key: 'footer.mapData' }] : footerLegal;
  for (const item of legalItems) {
    const li = el('li');
    li.append(footerItem(item));
    legalList.append(li);
  }
  legal.append(legalList);

  const copy = el('div', 'h-wrap h-footer-copy');
  copy.append(el('p', '', `© ${new Date().getFullYear()} Voluntis · Vilnius`));

  footer.replaceChildren(columns, legal, copy);
}

/**
 * Apačios stulpelis „Paskyra“: svečiui – „Prisijungti“, „Registruotis“, prisijungusiam –
 * tik „Mano erdvė“ (nuoroda į jo rolės erdvę).
 */
export function updateFooterAccount(footer, user) {
  for (const node of footer.querySelectorAll('[data-auth]')) {
    node.hidden = node.dataset.auth !== (user ? 'user' : 'guest');
    if (user && node.dataset.auth === 'user') node.querySelector('a').href = homeFor(user);
  }
}

/**
 * Paruošia puslapį: viršų, apačią, vertimus ir kalbos mygtuką.
 * `render(lang)` – puslapio funkcija, kuri piešia jo turinį. Ji kviečiama pradžioje
 * ir kaskart pakeitus kalbą.
 */
export function setupPage({ page, render, mapCredit = false }) {
  const header = document.querySelector('[data-site-header]');
  const footer = document.querySelector('[data-site-footer]');
  if (header) {
    buildHeader(header, page);
    getCurrentUser().then((user) => showAccount(header, user));
  }
  const area = currentArea();
  if (area) guardArea(area);
  if (footer) {
    buildFooter(footer, { mapCredit });
    getCurrentUser().then((user) => updateFooterAccount(footer, user));
  }
  setupBackToTop();
  setupCookieNotice();

  const draw = () => {
    const lang = getLang();
    applyTranslations(document, lang);
    render(lang);
  };
  // Kalba pasirenkama meniu skydelio nustatymuose (settings.js).
  document.addEventListener('voluntis:lang', (event) => {
    setLang(event.detail);
    draw();
  });
  draw();
  enhanceSelects();
}

// ---------- Mygtukas „Į viršų“ ----------

/** Kiek pikselių reikia nuslinkti žemyn, kad atsirastų mygtukas „Į viršų“. */
export const BACK_TO_TOP_OFFSET = 400;

/** Ar rodyti mygtuką „Į viršų“? Taip, kai nuslinkta daugiau nei BACK_TO_TOP_OFFSET. */
export function shouldShowBackToTop(scrollY) {
  return scrollY > BACK_TO_TOP_OFFSET;
}

/**
 * Apvalių kampų mygtukas dešiniame apatiniame kampe. Atsiranda nuslinkus žemyn,
 * paspaudus sklandžiai grąžina į puslapio viršų (be animacijos, jei vartotojas jų nenori).
 */
function setupBackToTop() {
  const button = el('button', 'h-to-top');
  button.type = 'button';
  button.dataset.i18nLabel = 'nav.backToTop';
  button.setAttribute('aria-label', t('nav.backToTop', getLang()));
  button.append(backToTopArrow());
  document.body.append(button);

  // Pagrindiniame puslapyje (su žemėlapiu) mygtukas ryškėja kartu su viršaus fonu:
  // ta pati reikšmė --map-fade, tas pats slinkimo momentas. Kituose puslapiuose –
  // atsiranda nuslinkus BACK_TO_TOP_OFFSET.
  const map = document.querySelector('[data-city]');
  const header = document.querySelector('[data-site-header]');
  const linkedToMap = Boolean(map && header);
  button.classList.toggle('is-map-linked', linkedToMap);

  const update = () => {
    if (linkedToMap) {
      const fade = currentMapFade(map, header);
      button.style.setProperty('--map-fade', fade.toFixed(3));
      button.classList.toggle('is-visible', fade > 0);
    } else {
      button.classList.toggle('is-visible', shouldShowBackToTop(globalThis.scrollY));
    }
  };
  globalThis.addEventListener('scroll', update, { passive: true });
  globalThis.addEventListener('resize', update);
  update();

  button.addEventListener('click', () => {
    const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    globalThis.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

/** Rodyklė aukštyn (SVG). Ekrano skaitytuvai jos neskaito – pavadinimas yra aria-label. */
function backToTopArrow() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'h-to-top-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M12 19V5M5 12l7-7 7 7');
  svg.append(path);
  return svg;
}

// ---------- Dažni klausimai ----------

/**
 * Dažnų klausimų blokas: kairėje klausimų sąrašas, dešinėje tamsi kortelė su atsakymu.
 * Telefone atsakymas atsiranda tiesiai po paspaustu klausimu (tai sutvarko CSS).
 * Raktai i18n faile: `${prefix}1.q`, `${prefix}1.a` ir nebūtinas `${prefix}1.a2` (tęsinys).
 * `ask` – nebūtinas paskutinis paryškintas mygtukas (pvz. „Užduoti klausimą“):
 * { labelKey: 'i18n raktas', onClick: funkcija }. Jis ne atidaro atsakymą, o iškviečia onClick.
 * Grąžina funkciją, kuri perpiešia tekstus pakeitus kalbą.
 */
export function setupFaq(container, prefix, count, { ask } = {}) {
  let open = 0;
  // Atsakymo kortelė kompiuteryje užima visų mygtukų aukštį (kartu su „Užduoti klausimą“).
  container.style.setProperty('--faq-count', String(count + (ask ? 1 : 0)));
  const questions = () => [...container.querySelectorAll('.h-faq-q:not(.h-faq-q--ask)')];

  const number = (i) => String(i + 1).padStart(2, '0');

  function select(i, focus = false) {
    open = i;
    questions().forEach((button, index) => {
      button.setAttribute('aria-expanded', String(index === open));
      if (index === open && focus) button.focus();
    });
    container.querySelectorAll('.h-faq-a').forEach((answer, index) => {
      answer.hidden = index !== open;
    });
  }

  function render(lang) {
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const n = i + 1;
      const id = `${container.id || 'faq'}-${n}`;
      const button = el('button', 'h-faq-q');
      button.type = 'button';
      button.id = `${id}-q`;
      button.setAttribute('aria-controls', `${id}-a`);
      button.append(el('span', 'h-faq-num', number(i)), el('span', '', t(`${prefix}${n}.q`, lang)));
      button.addEventListener('click', () => select(i));

      const answer = el('div', 'h-faq-a');
      answer.id = `${id}-a`;
      answer.setAttribute('role', 'region');
      answer.setAttribute('aria-labelledby', button.id);
      const big = el('span', 'h-faq-big', number(i));
      big.setAttribute('aria-hidden', 'true');
      answer.append(big, el('p', 'h-faq-title', t(`${prefix}${n}.q`, lang)));
      answer.append(el('p', '', t(`${prefix}${n}.a`, lang)));
      const more = t(`${prefix}${n}.a2`, lang);
      if (more !== `${prefix}${n}.a2`) answer.append(el('p', '', more));
      nodes.push(button, answer);
    }
    if (ask) {
      const button = el('button', 'h-faq-q h-faq-q--ask');
      button.type = 'button';
      button.setAttribute('aria-haspopup', 'dialog');
      button.append(el('span', 'h-faq-num', number(count)), el('span', '', t(ask.labelKey, lang)));
      button.addEventListener('click', ask.onClick);
      nodes.push(button);
    }
    container.replaceChildren(...nodes);
    select(open);
  }

  // Rodyklės aukštyn ir žemyn pereina tarp klausimų, Home ir End – į pirmą ir paskutinį.
  container.addEventListener('keydown', (event) => {
    const buttons = questions();
    const index = buttons.indexOf(event.target);
    if (index < 0) return;
    const moves = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: count - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    select((moves[event.key] + count) % count, true);
  });

  return render;
}

// ---------- Dialogai ----------

/**
 * Paruošia <dialog> langą: mygtukai su data-open="id" jį atidaro,
 * mygtukai su data-close jį uždaro. Paspaudus už lango ribų, jis taip pat užsidaro.
 */
export function setupDialog(dialog) {
  document.querySelectorAll(`[data-open="${dialog.id}"]`).forEach((button) => {
    button.addEventListener('click', () => openDialog(dialog));
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
  });
}

export function openDialog(dialog) {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

/** Trumpam parodo pranešimą (pvz. „Nukopijuota“) ir po kelių sekundžių jį išvalo. */
export function flashStatus(node, text, ms = 4000) {
  node.textContent = text;
  clearTimeout(node.flashTimer);
  node.flashTimer = setTimeout(() => {
    node.textContent = '';
  }, ms);
}

/** Šiandienos data ISO formatu (YYYY-MM-DD) pagal vartotojo laiką. */
export function todayIso(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Parodo formos klaidas prie laukų. `errors` – { laukas: 'i18n raktas' }. */
export function showFormErrors(form, fields, errors, lang) {
  for (const field of fields) {
    const input = form.elements[field];
    const message = errors[field] ? t(errors[field], lang) : '';
    const box = form.querySelector(`[data-error="${field}"]`);
    if (box) box.textContent = message;
    input?.setAttribute('aria-invalid', String(Boolean(errors[field])));
  }
  const first = fields.find((field) => errors[field]);
  return first;
}
