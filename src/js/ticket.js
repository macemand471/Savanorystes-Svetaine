// Veiklos „bilietas“: spalvota kairė dalis su data ir balta dalis su informacija.
// Naudojamas veiklų puslapyje ir organizacijų puslapio peržiūroje.
import { categories, districts } from '../data/catalog.js';
import { countText, t } from './i18n.js';
import { el, icon } from './layout.js';
import { formatDate } from './filter.js';

const locale = (lang) => (lang === 'en' ? 'en-GB' : 'lt-LT');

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

/** Trumpas mėnuo, pvz. „GRUOD“ arba „DEC“. */
export function shortMonth(iso, lang = 'lt') {
  if (lang !== 'en') return LT_MONTHS[Number(iso.slice(5, 7)) - 1];
  return new Intl.DateTimeFormat(locale(lang), { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${iso}T00:00:00Z`))
    .toLocaleUpperCase(locale(lang));
}

/** Trumpa data žemėlapio bilietui, pvz. „sau. 9“ arba „9 Jan“. */
export function shortDate(iso, lang = 'lt') {
  const day = Number(iso.slice(8, 10));
  if (lang !== 'en') return `${shortMonth(iso, lang).toLocaleLowerCase('lt-LT')}. ${day}`;
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

/** Kiek valandų duoda veikla, pvz. „+1,5 val.“ arba „+1.5 h“. */
export function hoursText(hours, lang = 'lt') {
  return `+${String(hours).replace('.', lang === 'en' ? '.' : ',')} ${t('acts.hoursUnit', lang)}`;
}

/**
 * Sukuria bilietą. `options`:
 *  - saved: ar veikla išsaugota (žymė)
 *  - onSave(item): paspaudus žymę; jei nėra, žymė nerodoma
 *  - onShare(item, status): paspaudus „Dalintis“; jei nėra, mygtukas nerodomas. status – vieta pranešimui
 *  - onRegister(item, button): paspaudus „Registruotis“; jei nėra, mygtukas neaktyvus
 *  - registered: ar prisijungęs mokinys jau užsirašęs (mygtukas tada „Užsirašei“)
 */
export function createTicket(item, lang = 'lt', options = {}) {
  const { saved = false, registered = false, onSave, onShare, onRegister } = options;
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
  const actions = el('div', 'v-actions');
  const shareStatus = el('div', 'v-share-status');
  if (onShare) {
    const share = el('button', 'v-action v-share');
    share.type = 'button';
    share.setAttribute('aria-label', `${t('acts.share', lang)}: ${item.title[lang]}`);
    share.title = t('acts.share', lang);
    share.append(icon('share'));
    share.addEventListener('click', () => onShare(item, shareStatus));
    shareStatus.setAttribute('role', 'status');
    actions.append(share);
  }
  if (onSave) {
    const mark = el('button', 'v-action v-save');
    mark.type = 'button';
    mark.setAttribute('aria-pressed', String(saved));
    mark.setAttribute('aria-label', `${t('acts.save', lang)}: ${item.title[lang]}`);
    mark.title = saved ? t('acts.saved', lang) : t('acts.save', lang);
    mark.append(icon('bookmark'));
    mark.addEventListener('click', () => onSave(item, mark));
    actions.append(mark);
  }
  if (actions.children.length) top.append(actions);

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
  const hours = el('span', 'v-hours', hoursText(item.hours, lang).toLocaleUpperCase(locale(lang)));
  // Viešame sąraše serveris praneša, kiek vietų dar laisva (spotsLeft).
  const left = item.spotsLeft ?? item.spots;
  const spots = el(
    'span',
    'v-spots',
    left > 0 ? countText(left, 'acts.spots', lang) : t('signup.noSpots', lang),
  );
  const register = el(
    'button',
    `h-btn ${registered ? 'h-btn-line' : 'h-btn-dark'} h-btn-small v-register`,
    t(registered ? 'signup.registered' : 'acts.register', lang),
  );
  register.type = 'button';
  register.setAttribute('aria-label', `${register.textContent}: ${item.title[lang]}`);
  if (onRegister) register.addEventListener('click', () => onRegister(item, register));
  else register.disabled = true;
  foot.append(hours, spots, register);

  body.append(top, title, when, org, place, foot);
  if (onShare) body.append(shareStatus);
  card.append(stub, body);
  return card;
}
