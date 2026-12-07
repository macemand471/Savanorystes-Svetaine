// Veiklos „bilietas“: spalvota kairė dalis su data ir balta dalis su informacija.
// Naudojamas veiklų puslapyje ir organizacijų puslapio peržiūroje.
import { categories, districts } from '../data/catalog.js';
import { countText, locale, t } from './i18n.js';
import { el, icon } from './layout.js';
import { formatDate } from './filter.js';

// Naršyklės lietuviškas trumpas mėnuo yra tik skaičius („12“), todėl trumpinius rašome patys.
const LT_MONTHS = [
  'SAU',
  'VAS',
  'KOV',
  'BAL',
  'GEG',
  'BIRŽ',
  'LIEP',
  'RUGP',
  'RUGS',
  'SPAL',
  'LAPKR',
  'GRUOD',
];

/** Trumpas mėnuo, pvz. „GRUOD“, „DEC“ arba „ДЕК“. */
export function shortMonth(iso, lang = 'lt') {
  if (lang === 'lt') return LT_MONTHS[Number(iso.slice(5, 7)) - 1];
  return new Intl.DateTimeFormat(locale(lang), { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace('.', '') // rusiškai naršyklė rašo „дек.“, bilietui taško nereikia
    .toLocaleUpperCase(locale(lang));
}

/**
 * Sukuria bilietą. `options`:
 *  - saved: ar veikla išsaugota (žymė)
 *  - onSave(item): paspaudus žymę; jei nėra, žymė nerodoma
 *  - onRegister(item, button): paspaudus „Registruotis“; jei nėra, mygtukas neaktyvus
 */
export function createTicket(item, lang = 'lt', options = {}) {
  const { saved = false, onSave, onRegister } = options;
  const card = el('article', `v-ticket v-cat-${item.category}`);

  // Kairė dalis su data. Ekrano skaitytuvams data pasakoma pilnai žemiau.
  const stub = el('div', 'v-stub');
  stub.setAttribute('aria-hidden', 'true');
  stub.append(
    el('span', 'v-day', String(Number(item.date.slice(8, 10)))),
    el('span', 'v-month', shortMonth(item.date, lang)),
    el('span', 'v-time', item.time),
  );

  const body = el('div', 'v-body');
  const top = el('div', 'v-top');
  top.append(el('span', 'v-area', categories[item.category]?.[lang] ?? item.category));
  if (onSave) {
    const mark = el('button', 'v-save');
    mark.type = 'button';
    mark.setAttribute('aria-pressed', String(saved));
    mark.setAttribute('aria-label', `${t('acts.save', lang)}: ${item.title[lang]}`);
    mark.title = saved ? t('acts.saved', lang) : t('acts.save', lang);
    mark.append(icon('bookmark'));
    mark.addEventListener('click', () => onSave(item, mark));
    top.append(mark);
  }

  const title = el('h3', 'v-title', item.title[lang]);
  const when = el('p', 'p-visually-hidden', `${formatDate(item.date, lang)}, ${item.time}`);

  const org = el('p', 'v-line');
  org.append(
    item.verified ? icon('verified', 'h-icon v-verified') : icon('time', 'h-icon v-unverified'),
    el('span', '', item.organization),
    el(
      'span',
      'p-visually-hidden',
      ` (${t(item.verified ? 'acts.verified' : 'acts.notVerified', lang)})`,
    ),
  );
  if (!item.verified) org.title = t('acts.notVerified', lang);

  const place = el('p', 'v-line');
  place.append(
    icon('place'),
    el('span', '', `${item.address}, ${districts[item.district]?.[lang] ?? item.district}`),
  );

  const foot = el('div', 'v-foot');
  const hours = el(
    'span',
    'v-hours',
    `+${String(item.hours).replace('.', lang === 'en' ? '.' : ',')} ${t('acts.hoursUnit', lang).toLocaleUpperCase(locale(lang))}`,
  );
  const spots = el('span', 'v-spots', countText(item.spots, 'acts.spots', lang));
  const register = el(
    'button',
    'h-btn h-btn-dark h-btn-small v-register',
    t('acts.register', lang),
  );
  register.type = 'button';
  register.setAttribute('aria-label', `${t('acts.register', lang)}: ${item.title[lang]}`);
  if (onRegister) register.addEventListener('click', () => onRegister(item, register));
  else register.disabled = true;
  foot.append(hours, spots, register);

  body.append(top, title, when, org, place, foot);
  card.append(stub, body);
  return card;
}
