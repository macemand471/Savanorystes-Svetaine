import '../styles/main.css';
import { opportunities } from '../data/opportunities.js';
import { districts, categories } from '../data/catalog.js';
import { sampleClass } from '../data/sampleClass.js';
import { applyTranslations, getLang, setLang, t } from './i18n.js';
import { catalogOptions, filterOpportunities, readSearchParams } from './filter.js';
import { renderClassRows, renderList } from './render.js';
import { classToCsv } from './progress.js';

// Aktyvus meniu punktas.
const current = location.pathname.split('/').pop() || 'index.html';
document.querySelectorAll('.nav a').forEach((link) => {
  const href = link.getAttribute('href');
  if (href === current || href === current.replace(/\.html$/, '')) {
    link.setAttribute('aria-current', 'page');
  }
});

const featured = document.querySelector('[data-featured]');
const form = document.querySelector('[data-filters]');
const list = document.querySelector('[data-list]');
const classTable = document.querySelector('[data-class-rows]');

function fillSelect(select, catalog, lang) {
  const value = select.value;
  const first = select.options[0];
  select.replaceChildren(
    first,
    ...catalogOptions(catalog, lang).map(([key, name]) => new Option(name, key)),
  );
  select.value = value;
}

function updateList() {
  const lang = getLang();
  const { district, category, query } = Object.fromEntries(new FormData(form));
  renderList(list, filterOpportunities(opportunities, { district, category, query }, lang), lang);
}

function render() {
  const lang = getLang();
  applyTranslations(document, lang);
  if (featured)
    renderList(featured, filterOpportunities(opportunities, {}, lang).slice(0, 3), lang);
  if (form && list) {
    fillSelect(form.elements.district, districts, lang);
    fillSelect(form.elements.category, categories, lang);
    updateList();
  }
  if (classTable) {
    document.querySelector('[data-class-code]').textContent = sampleClass.joinCode;
    document.querySelector('[data-class-norm]').textContent = String(sampleClass.requiredHours);
    renderClassRows(classTable, sampleClass, lang);
  }
}

if (form) {
  // Paieška iš pagrindinio puslapio atkeliauja adrese, pvz. veiklos?query=šunys&district=antakalnis.
  const { query, district } = readSearchParams(location.search, districts);
  form.elements.query.value = query;
  fillSelect(form.elements.district, districts, getLang());
  form.elements.district.value = district;
  form.addEventListener('input', updateList);
  form.addEventListener('submit', (event) => event.preventDefault());
}

document.querySelector('[data-lang-toggle]')?.addEventListener('click', () => {
  setLang(getLang() === 'lt' ? 'en' : 'lt');
  render();
});

document.querySelector('[data-export]')?.addEventListener('click', () => {
  const headers = [
    t('teachers.student'),
    'Klasė / Class',
    t('teachers.hours'),
    t('teachers.norm'),
    t('teachers.progress'),
    t('teachers.reflections'),
  ];
  // BOM, kad Excel teisingai atpažintų lietuviškas raides.
  const blob = new Blob(['﻿' + classToCsv(sampleClass, headers)], {
    type: 'text/csv;charset=utf-8',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `voluntis-${sampleClass.name}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
});

render();
