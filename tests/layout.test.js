import { beforeEach, describe, expect, it } from 'vitest';
import { applyTranslations, messages, setLang } from '../src/js/i18n.js';
import { homeRedirect } from '../src/js/auth.js';
import {
  headerFade,
  isHeaderOverMap,
  setupFaq,
  setupPage,
  shouldShowBackToTop,
  updateFooterAccount,
} from '../src/js/layout.js';

describe('i18n', () => {
  it('abi kalbos turi tuos pačius raktus', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.lt).sort());
  });

  it('išverčia puslapio elementus ir nustato lang', () => {
    document.body.innerHTML = '<h1 data-i18n="home.title"></h1>';
    applyTranslations(document, 'en');
    expect(document.querySelector('h1').textContent).toBe('Find volunteering in your district');
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('dažni klausimai', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="duk"></div>';
  });

  it('pradžioje atidarytas pirmas klausimas, paspaudus – kitas', () => {
    const box = document.getElementById('duk');
    setupFaq(box, 'schools.faq', 4)('lt');
    const buttons = box.querySelectorAll('.h-faq-q');
    const answers = box.querySelectorAll('.h-faq-a');
    expect(buttons).toHaveLength(4);
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(answers[1].hidden).toBe(true);

    buttons[2].click();
    expect(buttons[0].getAttribute('aria-expanded')).toBe('false');
    expect(buttons[2].getAttribute('aria-expanded')).toBe('true');
    expect(answers[2].hidden).toBe(false);
    expect(answers[2].textContent).toContain(messages.lt['schools.faq3.a']);
  });

  it('rodyklė žemyn pereina prie kito klausimo', () => {
    const box = document.getElementById('duk');
    setupFaq(box, 'schools.faq', 4)('lt');
    const buttons = box.querySelectorAll('.h-faq-q');
    buttons[3].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('„Užduoti klausimą“ yra paskutinis mygtukas ir iškviečia onClick', () => {
    const box = document.getElementById('duk');
    let clicks = 0;
    const ask = { labelKey: 'ask.title', onClick: () => clicks++ };
    setupFaq(box, 'schools.faq', 4, { ask })('lt');
    const buttons = box.querySelectorAll('.h-faq-q');
    expect(buttons).toHaveLength(5);
    expect(buttons[4].textContent).toBe('05' + messages.lt['ask.title']);
    buttons[4].click();
    expect(clicks).toBe(1);
    expect(box.querySelectorAll('.h-faq-a')).toHaveLength(4);
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
  });
});

describe('viršus', () => {
  it('logotipo pavadinimas prasideda matomu žodžiu (WCAG 2.5.3)', () => {
    document.body.innerHTML =
      '<header data-site-header></header><footer data-site-footer></footer>';
    setupPage({ page: 'veiklos', render: () => {} });
    const logo = document.querySelector('.h-logo');
    expect(logo.textContent).toBe('voluntis');
    for (const language of ['lt', 'en']) {
      expect(messages[language]['logo.label'].toLowerCase()).toContain(logo.textContent);
    }
  });

  it('pažymi aktyvų puslapį ir atidaro meniu telefone', () => {
    document.body.innerHTML =
      '<header data-site-header></header><footer data-site-footer></footer>';
    setupPage({ page: 'mokytojams', render: () => {} });
    const current = document.querySelector('[aria-current=page]');
    expect(current.getAttribute('href')).toBe('/mokytojams');
    const menu = document.querySelector('.h-menu-btn');
    menu.click();
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.h-nav').classList.contains('is-open')).toBe(true);
  });

  it('viešame puslapyje meniu po mygtuku, be „Žemėlapis“; kalba – nustatymuose meniu', () => {
    document.body.innerHTML =
      '<header data-site-header></header><footer data-site-footer></footer>';
    setupPage({ page: 'veiklos', render: () => {} });
    const header = document.querySelector('[data-site-header]');
    expect(header.classList.contains('h-header--menu')).toBe(true);
    const links = [...header.querySelectorAll('.h-nav a:not(.h-nav-mobile)')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/veiklos',
      '/mokiniams',
      '/mokykloms',
      '/mokytojams',
      '/organizacijoms',
    ]);
    // Paspaudus nuorodą meniu užsidaro
    header.querySelector('.h-menu-btn').click();
    links[1].addEventListener('click', (event) => event.preventDefault());
    links[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(header.querySelector('.h-nav').classList.contains('is-open')).toBe(false);

    // Nustatymai – meniu skydelio apačioje, krumpliaračio mygtuko viršuje nebėra
    expect(header.querySelector('.h-nav .st')).not.toBeNull();
    expect(header.querySelector('.st-btn, [data-settings-toggle]')).toBeNull();

    // Kalbos pasirinkimas nustatymuose perpiešia puslapį angliškai
    const english = header.querySelector('.h-nav input[name=kalba][value=en]');
    english.checked = true;
    english.dispatchEvent(new Event('change'));
    expect(document.documentElement.lang).toBe('en');
    expect(header.querySelector('.h-menu-btn span').textContent).toBe(messages.en['nav.menu']);
    setLang('lt');
  });
});

describe('erdvės meniu', () => {
  it('paskutinis punktas – „Pagrindinis puslapis“, o viršuje jo nėra', () => {
    document.body.innerHTML =
      '<header data-site-header></header><main hidden></main><footer data-site-footer></footer>';
    document.body.dataset.area = 'school';
    setupPage({ page: 'klases', render: () => {} });
    delete document.body.dataset.area;
    const last = [...document.querySelectorAll('.h-nav > a:not(.h-nav-mobile)')].at(-1);
    expect(last.getAttribute('href')).toBe('/');
    expect(last.textContent).toBe(messages.lt['nav.mainPage']);
    expect(document.querySelector('.h-area-links a[href="/"]')).toBeNull();
  });
});

describe('pagrindinis puslapis prisijungusiam', () => {
  const origin = 'https://voluntis.lt';

  it('atidarius adresą ar atėjus iš kitos svetainės – į savo skydelį', () => {
    expect(homeRedirect({ role: 'student' }, '', origin)).toBe('/mokinys');
    expect(homeRedirect({ role: 'teacher' }, '', origin)).toBe('/mokytojas');
    expect(homeRedirect({ role: 'school' }, 'https://www.google.com/', origin)).toBe('/mokykla');
    expect(homeRedirect({ role: 'organization' }, '', origin)).toBe('/organizacija');
    expect(homeRedirect({ role: 'admin' }, '', origin)).toBe('/admin');
  });

  it('paspaudus nuorodą pačioje svetainėje arba neprisijungus – lieka pagrindiniame', () => {
    expect(homeRedirect({ role: 'school' }, `${origin}/mokykla`, origin)).toBeNull();
    expect(homeRedirect(null, '', origin)).toBeNull();
  });
});

describe('viršus virš žemėlapio', () => {
  it('permatomas, kol žemėlapio apačia žemiau viršaus', () => {
    expect(isHeaderOverMap(600, 88)).toBe(true);
    expect(isHeaderOverMap(88, 88)).toBe(false);
    expect(isHeaderOverMap(-200, 88)).toBe(false);
  });
});

describe('mygtukas „Į viršų“', () => {
  it('rodomas tik nuslinkus daugiau nei 400 px', () => {
    expect(shouldShowBackToTop(0)).toBe(false);
    expect(shouldShowBackToTop(400)).toBe(false);
    expect(shouldShowBackToTop(401)).toBe(true);
  });
});

describe('viršaus fono ryškėjimas', () => {
  it('ryškėja tik nuslinkus 80 % žemėlapio', () => {
    expect(headerFade(0.1)).toBe(0);
    expect(headerFade(0.8)).toBe(0);
    expect(headerFade(0.9)).toBeCloseTo(0.5);
    expect(headerFade(1.2)).toBe(1);
  });
});

describe('apačia', () => {
  it('be tarpinių tekstų [..] ir be nuorodų be adreso', () => {
    document.body.innerHTML =
      '<header data-site-header></header><footer data-site-footer></footer>';
    setupPage({ page: 'veiklos', render: () => {} });
    const footer = document.querySelector('[data-site-footer]');
    expect(footer.textContent).not.toMatch(/\[/);
    expect(footer.querySelectorAll('.h-footer-columns span')).toHaveLength(0);
  });

  it('prisijungusiam vietoj „Prisijungti“ – „Mano erdvė“ į jo erdvę', () => {
    document.body.innerHTML =
      '<header data-site-header></header><footer data-site-footer></footer>';
    setupPage({ page: 'veiklos', render: () => {} });
    const footer = document.querySelector('[data-site-footer]');
    const visible = () =>
      [...footer.querySelectorAll('[data-auth]')]
        .filter((li) => !li.hidden)
        .map((li) => li.querySelector('a').getAttribute('href'));

    updateFooterAccount(footer, null);
    expect(visible()).toEqual(['/prisijungti', '/registracija', '/slaptazodis']);
    updateFooterAccount(footer, { role: 'teacher' });
    expect(visible()).toEqual(['/mokytojas']);
  });
});
