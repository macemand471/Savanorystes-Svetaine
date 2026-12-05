import { districts, categories } from '../data/catalog.js';
import { formatDate } from './filter.js';
import { progressPercent } from './progress.js';
import { t } from './i18n.js';

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

/** Veiklos kortelė. Naudojamas textContent, kad duomenys nebūtų vykdomi kaip HTML. */
export function createCard(item, lang = 'lt') {
  const card = el('article', 'card');
  const tags = el('div', 'tags');
  tags.append(el('span', 'tag', categories[item.category]?.[lang] ?? item.category));
  if (item.verified) tags.append(el('span', 'tag tag-verified', `✓ ${t('opps.verified', lang)}`));

  const meta = [
    item.organization,
    districts[item.district]?.[lang] ?? item.district,
    formatDate(item.date, lang),
    `${item.hours} ${t('opps.hours', lang)}`,
  ].join(' · ');

  card.append(
    tags,
    el('h3', '', item.title[lang]),
    el('p', 'meta', meta),
    el('p', '', item.description[lang]),
  );
  return card;
}

export function renderList(container, items, lang = 'lt') {
  container.replaceChildren(...items.map((item) => createCard(item, lang)));
  if (items.length === 0) container.append(el('p', 'empty', t('opps.empty', lang)));
}

/** Mokytojo klasės lentelės eilutės. */
export function renderClassRows(tbody, klass, lang = 'lt') {
  const num = (n) => n.toLocaleString(lang === 'en' ? 'en-GB' : 'lt-LT');
  tbody.replaceChildren(
    ...klass.students.map((s) => {
      const pct = progressPercent(s.confirmedHours, klass.requiredHours);
      const row = el('tr');
      const bar = el('div', 'bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuenow', String(pct));
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      const fill = el('span');
      fill.style.width = `${pct}%`;
      bar.append(fill);
      const progress = el('td');
      progress.append(bar, el('small', '', `${pct}%`));
      row.append(
        el('td', '', s.name),
        el('td', '', `${num(s.confirmedHours)} / ${num(klass.requiredHours)}`),
        el('td', '', String(s.reflections)),
        progress,
      );
      return row;
    }),
  );
}
