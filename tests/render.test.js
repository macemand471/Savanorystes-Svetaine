import { describe, expect, it } from 'vitest';
import { createCard, renderList } from '../src/js/render.js';

const item = {
  id: 99,
  title: '<img src=x onerror=alert(1)>',
  organization: 'Org',
  city: 'Vilnius',
  category: 'Testas',
  date: '2026-12-19',
  description: 'Aprašymas',
};

describe('render', () => {
  it('rodo duomenis kaip tekstą, ne HTML', () => {
    const card = createCard(item);
    expect(card.querySelector('img')).toBeNull();
    expect(card.querySelector('h3').textContent).toBe(item.title);
  });

  it('parodo pranešimą, kai sąrašas tuščias', () => {
    const container = document.createElement('div');
    renderList(container, []);
    expect(container.textContent).toContain('nerasta');
  });
});
