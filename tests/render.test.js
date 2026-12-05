import { describe, expect, it } from 'vitest';
import { createCard, renderClassRows, renderList } from '../src/js/render.js';
import { applyTranslations, t } from '../src/js/i18n.js';

const item = {
  id: 99,
  district: 'zirmunai',
  category: 'culture',
  date: '2026-12-19',
  hours: 2,
  organization: 'Org',
  verified: true,
  title: { lt: '<img src=x onerror=alert(1)>', en: 'Title' },
  description: { lt: 'Aprašymas', en: 'Description' },
};

describe('render', () => {
  it('rodo duomenis kaip tekstą, ne HTML', () => {
    const card = createCard(item, 'lt');
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('h3').textContent).toBe(item.title.lt);
    expect(card.textContent).toContain('Žirmūnai');
  });

  it('rodo angliškai', () => {
    const card = createCard(item, 'en');
    expect(card.querySelector('h3').textContent).toBe('Title');
    expect(card.textContent).toContain('Verified organisation');
  });

  it('parodo pranešimą, kai sąrašas tuščias', () => {
    const container = document.createElement('div');
    renderList(container, [], 'lt');
    expect(container.textContent).toBe(t('opps.empty', 'lt'));
  });

  it('piešia klasės eilutes su pažanga', () => {
    const tbody = document.createElement('tbody');
    renderClassRows(tbody, {
      requiredHours: 10,
      students: [{ name: 'A', confirmedHours: 5, reflections: 1 }],
    });
    expect(tbody.querySelector('[role=progressbar]').getAttribute('aria-valuenow')).toBe('50');
  });
});

describe('i18n', () => {
  it('abi kalbos turi tuos pačius raktus', async () => {
    const { messages } = await import('../src/js/i18n.js');
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.lt).sort());
  });

  it('išverčia puslapio elementus ir nustato lang', () => {
    document.body.innerHTML = '<h1 data-i18n="home.title"></h1>';
    applyTranslations(document, 'en');
    expect(document.querySelector('h1').textContent).toBe('Find volunteering in your district');
    expect(document.documentElement.lang).toBe('en');
  });
});
