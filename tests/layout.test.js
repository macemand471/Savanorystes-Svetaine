import { beforeEach, describe, expect, it } from 'vitest';
import { applyTranslations, countText, getLang, messages } from '../src/js/i18n.js';
import { categories, districts } from '../src/data/catalog.js';
import { opportunities } from '../src/data/opportunities.js';
import { setupFaq, setupPage } from '../src/js/layout.js';

describe('i18n', () => {
  it('visos kalbos turi tuos pačius raktus', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.lt).sort());
    expect(Object.keys(messages.ru).sort()).toEqual(Object.keys(messages.lt).sort());
  });

  it('seniūnijos, sritys ir veiklos turi rusišką vertimą', () => {
    for (const names of [...Object.values(districts), ...Object.values(categories)]) {
      expect(names.ru).toBeTruthy();
    }
    for (const item of opportunities) {
      expect(item.title.ru).toBeTruthy();
      expect(item.description.ru).toBeTruthy();
    }
  });

  it('rusiškai parenka teisingą žodžio formą', () => {
    expect(countText(1, 'acts.spots', 'ru')).toBe('1 место');
    expect(countText(3, 'acts.spots', 'ru')).toBe('3 места');
    expect(countText(12, 'acts.spots', 'ru')).toBe('12 мест');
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
    setupFaq(box, 'home.faq', 5)('lt');
    const buttons = box.querySelectorAll('.h-faq-q');
    const answers = box.querySelectorAll('.h-faq-a');
    expect(buttons).toHaveLength(5);
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(answers[1].hidden).toBe(true);

    buttons[2].click();
    expect(buttons[0].getAttribute('aria-expanded')).toBe('false');
    expect(buttons[2].getAttribute('aria-expanded')).toBe('true');
    expect(answers[2].hidden).toBe(false);
    expect(answers[2].textContent).toContain(messages.lt['home.faq3.a']);
  });

  it('rodyklė žemyn pereina prie kito klausimo', () => {
    const box = document.getElementById('duk');
    setupFaq(box, 'home.faq', 5)('lt');
    const buttons = box.querySelectorAll('.h-faq-q');
    buttons[4].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(buttons[0].getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(buttons[0]);
  });
});

describe('viršus', () => {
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

  it('kalbos meniu leidžia pasirinkti rusų kalbą', () => {
    localStorage.clear();
    document.body.innerHTML =
      '<header data-site-header></header><h1 data-i18n="home.title"></h1><footer data-site-footer></footer>';
    setupPage({ page: 'map', render: () => {} });
    const button = document.querySelector('.h-lang');
    const list = document.querySelector('.h-lang-menu');
    expect(list.hidden).toBe(true);

    button.click();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(list.querySelectorAll('button')).toHaveLength(3);

    list.querySelector('[data-lang="ru"]').click();
    expect(getLang()).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    expect(document.querySelector('h1').textContent).toBe(messages.ru['home.title']);
    expect(list.hidden).toBe(true);
    expect(button.textContent).toContain('RU');
    localStorage.clear();
  });
});
