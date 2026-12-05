import '../styles/main.css';
import { opportunities } from '../data/opportunities.js';
import { filterOpportunities, uniqueValues } from './filter.js';
import { renderList } from './render.js';

// Pažymime aktyvų meniu punktą.
const current = location.pathname.split('/').pop() || 'index.html';
document.querySelectorAll('.nav a').forEach((link) => {
  if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'page');
});

// Pagrindinis puslapis: artimiausios veiklos.
const featured = document.querySelector('[data-featured]');
if (featured) {
  renderList(featured, filterOpportunities(opportunities).slice(0, 3));
}

// Veiklų puslapis: sąrašas su filtrais.
const form = document.querySelector('[data-filters]');
const list = document.querySelector('[data-list]');
if (form && list) {
  const fill = (select, values) =>
    select.append(...values.map((value) => new Option(value, value)));
  fill(form.elements.city, uniqueValues(opportunities, 'city'));
  fill(form.elements.category, uniqueValues(opportunities, 'category'));

  const update = () => {
    const { city, category, query } = Object.fromEntries(new FormData(form));
    renderList(list, filterOpportunities(opportunities, { city, category, query }));
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => event.preventDefault());
  update();
}

// Kontaktų forma: kol kas be serverio, tik parodome patvirtinimą.
const contact = document.querySelector('[data-contact]');
if (contact) {
  contact.addEventListener('submit', (event) => {
    event.preventDefault();
    // TODO: prijungti tikrą formos siuntimą (el. paštas ar serveris).
    contact.querySelector('[data-status]').textContent =
      'Ačiū! Žinutė dar nesiunčiama – formos siuntimas bus prijungtas vėliau.';
    contact.reset();
  });
}
