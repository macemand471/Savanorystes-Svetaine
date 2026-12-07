// Bendros visų puslapių dalys: viršus su meniu, apačia, kalbos perjungimas,
// dažnų klausimų blokas ir mažos pagalbinės funkcijos (el, icon, dialogai).
import { contacts } from '../data/contacts.js';
import { applyTranslations, getLang, LANG_NAMES, LANGS, setLang, t } from './i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Meniu punktai. `page` – puslapio vardas, pagal kurį paryškiname aktyvų punktą. */
const NAV_LINKS = [
  { href: '/#zemelapis', key: 'nav.map', page: 'map' },
  { href: '/veiklos', key: 'nav.opportunities', page: 'veiklos' },
  { href: '/mokykloms', key: 'nav.schools', page: 'mokykloms' },
  { href: '/mokytojams', key: 'nav.teachers', page: 'mokytojams' },
  { href: '/organizacijoms', key: 'nav.organizations', page: 'organizacijoms' },
];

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
  cross: [['path', { d: 'M6 6l12 12M18 6L6 18' }]],
  bookmark: [['path', { d: 'M7 4h10v16l-5-4-5 4z' }]],
  menu: [['path', { d: 'M4 7h16M4 12h16M4 17h16' }]],
  chevron: [['path', { d: 'M7 10l5 5 5-5' }]],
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
  verified: [
    ['circle', { cx: 12, cy: 12, r: 9, class: 'i-fill' }],
    ['path', { d: 'M8 12.3l2.7 2.7L16 9.7', class: 'i-on-fill' }],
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

// Vėliavėlės kalbų meniu. Rusų kalbai vėliavos nenaudojame – rodome tik „RU“ ženkliuką.
// `id` reikalingas, nes ta pati vėliava puslapyje gali būti du kartus (mygtuke ir meniu).
let flagCount = 0;
function flag(lang) {
  if (lang === 'lt') {
    return `<svg class="h-flag" viewBox="0 0 5 3" aria-hidden="true">
      <rect width="5" height="1" fill="#fdb913" />
      <rect y="1" width="5" height="1" fill="#006a44" />
      <rect y="2" width="5" height="1" fill="#c1272d" />
    </svg>`;
  }
  if (lang === 'en') {
    const id = `veliava-kryzius-${++flagCount}`;
    return `<svg class="h-flag h-flag-wide" viewBox="0 0 60 30" aria-hidden="true">
      <clipPath id="${id}"><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" stroke-width="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clip-path="url(#${id})" stroke="#c8102e" stroke-width="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" stroke-width="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#c8102e" stroke-width="6" />
    </svg>`;
  }
  return '';
}

/**
 * Kalbos pasirinkimas: mygtukas su dabartine kalba (pvz. „LT“) ir meniu su visomis kalbomis.
 * Pasirinkus kalbą kviečiama `onPick(lang)`.
 */
function buildLangMenu(onPick) {
  const wrap = el('div', 'h-lang-wrap');
  const button = el('button', 'h-lang');
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'kalbos');
  const current = el('span', 'h-lang-current');
  button.append(current, icon('chevron', 'h-lang-chevron'));

  const list = el('ul', 'h-lang-menu');
  list.id = 'kalbos';
  list.hidden = true;
  const options = LANGS.map((code) => {
    const option = el('button', 'h-lang-option');
    option.type = 'button';
    option.lang = code;
    option.dataset.lang = code;
    // pastovus mūsų pačių SVG, ne vartotojo tekstas
    option.innerHTML =
      flag(code) ||
      `<span class="h-flag h-flag-code" aria-hidden="true">${code.toUpperCase()}</span>`;
    option.append(el('span', '', LANG_NAMES[code]));
    option.addEventListener('click', () => {
      close();
      button.focus();
      onPick(code);
    });
    const item = el('li');
    item.append(option);
    list.append(item);
    return option;
  });

  function open(isOpen) {
    list.hidden = !isOpen;
    button.setAttribute('aria-expanded', String(isOpen));
  }
  const close = () => open(false);

  button.addEventListener('click', () => open(list.hidden));
  // Paspaudus už meniu ribų arba Escape meniu užsidaro.
  document.addEventListener('click', (event) => {
    if (!wrap.contains(event.target)) close();
  });
  wrap.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !list.hidden) {
      close();
      button.focus();
    }
  });

  /** Atnaujina mygtuką ir pažymi pasirinktą kalbą (kviečiama pakeitus kalbą). */
  function update(lang) {
    current.innerHTML = flag(lang); // pastovus mūsų pačių SVG
    current.append(el('span', '', lang.toUpperCase()));
    button.setAttribute('aria-label', `${t('lang.label', lang)}: ${LANG_NAMES[lang]}`);
    for (const option of options) {
      if (option.dataset.lang === lang) option.setAttribute('aria-current', 'true');
      else option.removeAttribute('aria-current');
    }
  }

  wrap.append(button, list);
  return { element: wrap, update };
}

/**
 * Piešia viršų: logotipas, meniu (telefone – po mygtuku „Meniu“) ir kalbos pasirinkimas.
 * Grąžina kalbos meniu, kad jį būtų galima atnaujinti pakeitus kalbą.
 */
function buildHeader(header, activePage, onPickLang) {
  header.className = 'h-header';
  const inner = el('div', 'h-wrap h-header-inner');

  const logo = el('a', 'h-logo');
  logo.href = '/';
  logo.dataset.i18nLabel = 'logo.label';
  logo.append(el('span', 'h-logo-v', 'v'), 'olunt', el('span', 'h-logo-i', 'ı'), 's');

  const nav = el('nav', 'h-nav');
  nav.id = 'meniu';
  nav.dataset.i18nLabel = 'nav.main';
  for (const link of NAV_LINKS) {
    const a = el('a');
    a.href = link.href;
    const text = el('span');
    text.dataset.i18n = link.key;
    a.append(text);
    if (link.page === activePage) a.setAttribute('aria-current', 'page');
    nav.append(a);
  }

  const tools = el('div', 'h-header-tools');
  const langMenu = buildLangMenu(onPickLang);

  const menu = el('button', 'h-menu-btn');
  menu.type = 'button';
  menu.setAttribute('aria-expanded', 'false');
  menu.setAttribute('aria-controls', 'meniu');
  const menuText = el('span');
  menuText.dataset.i18n = 'nav.menu';
  menu.append(icon('menu', ''), menuText);
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') !== 'true';
    menu.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  });
  // Escape uždaro atidarytą meniu telefone.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.classList.contains('is-open')) {
      nav.classList.remove('is-open');
      menu.setAttribute('aria-expanded', 'false');
      menu.focus();
    }
  });

  tools.append(langMenu.element, menu);
  inner.append(logo, nav, tools);
  header.replaceChildren(inner);
  return langMenu;
}

/** Piešia apačią: kontaktai (jei užpildyti) ir teisinė informacija. */
function buildFooter(footer, { mapCredit = false } = {}) {
  footer.className = 'h-footer';
  const contactsRow = el('div', 'h-wrap h-footer-contacts');
  contactsRow.dataset.contacts = '';

  const bottom = el('div', 'h-wrap h-footer-bottom');
  const copy = el('span', '', `© ${new Date().getFullYear()} Voluntis · Vilnius`);
  const legal = el('nav');
  legal.dataset.i18nLabel = 'nav.legal';
  const privacy = el('a');
  privacy.href = '/privatumas';
  privacy.dataset.i18n = 'nav.privacy';
  legal.append(privacy);
  bottom.append(copy, legal);
  if (mapCredit) {
    const credit = el('span');
    credit.dataset.i18n = 'footer.mapData';
    bottom.append(credit);
  }
  footer.replaceChildren(contactsRow, bottom);
}

/** Užpildo kontaktų eilutę apačioje. Tušti kontaktai nerodomi. */
function renderContacts(lang) {
  const row = document.querySelector('[data-contacts]');
  if (!row) return;
  const parts = [];
  const add = (labelKey, text, href) => {
    const item = el('span');
    item.append(el('strong', '', t(labelKey, lang)), ' ');
    const link = el('a', '', text);
    link.href = href;
    item.append(link);
    parts.push(item);
  };
  if (contacts.email) add('footer.email', contacts.email, `mailto:${contacts.email}`);
  if (contacts.phone)
    add('footer.phone', contacts.phone, `tel:${contacts.phone.replace(/\s/g, '')}`);
  if (contacts.social.label && contacts.social.url)
    add('footer.social', contacts.social.label, contacts.social.url);
  row.replaceChildren(...parts);
  row.hidden = parts.length === 0;
}

/**
 * Paruošia puslapį: viršų, apačią, vertimus ir kalbos mygtuką.
 * `render(lang)` – puslapio funkcija, kuri piešia jo turinį. Ji kviečiama pradžioje
 * ir kaskart pakeitus kalbą.
 */
export function setupPage({ page, render, mapCredit = false }) {
  const header = document.querySelector('[data-site-header]');
  const footer = document.querySelector('[data-site-footer]');
  const pickLang = (lang) => {
    setLang(lang);
    draw();
  };
  const langMenu = header ? buildHeader(header, page, pickLang) : null;
  if (footer) buildFooter(footer, { mapCredit });

  function draw() {
    const lang = getLang();
    applyTranslations(document, lang);
    langMenu?.update(lang);
    renderContacts(lang);
    render(lang);
  }
  draw();
}

// ---------- Dažni klausimai ----------

/**
 * Dažnų klausimų blokas: kairėje klausimų sąrašas, dešinėje tamsi kortelė su atsakymu.
 * Telefone atsakymas atsiranda tiesiai po paspaustu klausimu (tai sutvarko CSS).
 * Raktai i18n faile: `${prefix}1.q`, `${prefix}1.a` ir nebūtinas `${prefix}1.a2` (tęsinys).
 * Grąžina funkciją, kuri perpiešia tekstus pakeitus kalbą.
 */
export function setupFaq(container, prefix, count) {
  let open = 0;
  container.style.setProperty('--faq-count', String(count));

  const number = (i) => String(i + 1).padStart(2, '0');

  function select(i, focus = false) {
    open = i;
    container.querySelectorAll('.h-faq-q').forEach((button, index) => {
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
    container.replaceChildren(...nodes);
    select(open);
  }

  // Rodyklės aukštyn ir žemyn pereina tarp klausimų, Home ir End – į pirmą ir paskutinį.
  container.addEventListener('keydown', (event) => {
    const buttons = [...container.querySelectorAll('.h-faq-q')];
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
