import { formatDate } from './filter.js';

/** Sukuria vienos veiklos kortelę. Naudoja textContent, kad duomenys nebūtų vykdomi kaip HTML. */
export function createCard(item) {
  const card = document.createElement('article');
  card.className = 'card';

  const tag = document.createElement('span');
  tag.className = 'tag';
  tag.textContent = item.category;

  const title = document.createElement('h3');
  title.textContent = item.title;

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent = `${item.organization} · ${item.city} · ${formatDate(item.date)}`;

  const description = document.createElement('p');
  description.textContent = item.description;

  card.append(tag, title, meta, description);
  return card;
}

export function renderList(container, items) {
  container.replaceChildren(...items.map(createCard));
  if (items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'Pagal pasirinktus filtrus veiklų nerasta.';
    container.append(empty);
  }
}
