// Nustatymai šoniniame meniu (po mygtuku „Meniu“): kalba (LT / EN) ir patarimų jungiklis.
// Svetainė turi tik tamsią temą, todėl temos pasirinkimo nėra (spalvos – src/styles/settings.css).
import { getLang } from './i18n.js';
import { hasTips, startTips, stopTips, tipsEnabled, setTipsEnabled } from './tips.js';

function make(tag, className, i18nKey) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (i18nKey) node.dataset.i18n = i18nKey;
  return node;
}

export const LANGS = ['lt', 'en'];

/**
 * Kalbos pasirinkimas: du mygtukai vienoje juostoje. Pakeitus kalbą siunčiamas įvykis
 * „voluntis:lang“ – jį gauna setupPage (layout.js) ir perpiešia puslapį nauja kalba.
 */
function languageChooser() {
  const group = make('fieldset', 'st-group');
  group.append(make('legend', 'st-label', 'settings.language'));
  const options = make('div', 'st-themes');
  // Tamsus fonas po pasirinkta kalba – vienas elementas, kuris nuslysta į kitą pusę (settings.css)
  const thumb = make('span', 'st-thumb');
  thumb.setAttribute('aria-hidden', 'true');
  options.append(thumb);
  for (const lang of LANGS) {
    const label = make('label', 'st-theme');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'kalba';
    input.value = lang;
    input.checked = getLang() === lang;
    input.addEventListener('change', () => {
      document.dispatchEvent(new CustomEvent('voluntis:lang', { detail: lang }));
    });
    const text = make('span', '', `settings.lang.${lang}`);
    text.lang = lang; // ekrano skaitytuvas taria kalbos pavadinimą ta kalba
    label.append(input, text);
    options.append(label);
  }
  group.append(options);
  return group;
}

/** Patarimų jungiklis (tikras checkbox su role="switch"). Rodomas tik puslapiuose su patarimais. */
function tipsSwitch(page, onTipsStart) {
  const row = make('div', 'st-group st-switch-row');
  const label = make('label', 'st-switch');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('role', 'switch');
  input.checked = tipsEnabled();
  input.setAttribute('aria-describedby', 'nustatymai-patarimai');
  const text = make('span', 'st-label', 'settings.tips');
  label.append(text, input, make('span', 'st-switch-track'));
  const hint = make('p', 'st-hint', 'settings.tipsHint');
  hint.id = 'nustatymai-patarimai';
  input.addEventListener('change', () => {
    setTipsEnabled(input.checked);
    if (input.checked) {
      onTipsStart();
      startTips(page, { restart: true });
    } else {
      stopTips();
    }
  });
  // Kai patarimai išjungiami pačiame debesėlyje, jungiklis irgi persijungia.
  document.addEventListener('voluntis:tips', () => {
    input.checked = tipsEnabled();
  });
  row.append(label, hint);
  return row;
}

/**
 * Sukuria nustatymų skiltį, kurią layout.js įdeda į meniu skydelio apačią.
 * `page` – puslapio vardas (pagal jį žinome, ar čia yra patarimų).
 * `onTipsStart` – kas daroma prieš rodant patarimus (pvz. uždaromas meniu, kad jo neuždengtų).
 */
export function buildSettings(page, { onTipsStart = () => {} } = {}) {
  const section = make('div', 'st');
  section.setAttribute('role', 'group');
  section.setAttribute('aria-labelledby', 'nustatymai-pavadinimas');
  const title = make('p', 'st-title', 'settings.title');
  title.id = 'nustatymai-pavadinimas';
  section.append(title, languageChooser());
  if (hasTips(page)) section.append(tipsSwitch(page, onTipsStart));
  return section;
}
