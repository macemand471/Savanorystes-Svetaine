// Nustatymai viršuje dešinėje: kalba (LT / EN), spalvų tema (šviesi / tamsi) ir patarimų jungiklis.
// Tema įrašoma naršyklėje (localStorage), kad liktų ir kitame puslapyje.
// Kad puslapis nesumirksėtų šviesiai, temą dar prieš piešimą uždeda public/theme-init.js.
// Kol vartotojas nesirinko, rodome šviesią temą.
import { getLang } from './i18n.js';
import { hasTips, startTips, stopTips, tipsEnabled, setTipsEnabled } from './tips.js';

export const THEMES = ['light', 'dark'];
const THEME_KEY = 'voluntis-theme';

/**
 * Kokią temą rodyti: tą, kurią vartotojas pasirinko, o jei dar nesirinko – šviesią.
 * `saved` – reikšmė iš localStorage.
 */
export function resolveTheme(saved) {
  return THEMES.includes(saved) ? saved : 'light';
}

export function getTheme() {
  return resolveTheme(globalThis.localStorage?.getItem(THEME_KEY));
}

/** Uždeda temą puslapiui (<html data-theme="dark">) ir ją įsimena. */
export function setTheme(theme) {
  globalThis.localStorage?.setItem(THEME_KEY, theme);
  document.documentElement.dataset.theme = theme;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Krumpliaračio ikona nustatymų mygtukui. */
function gearIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const circle = document.createElementNS(SVG_NS, 'circle');
  circle.setAttribute('cx', '12');
  circle.setAttribute('cy', '12');
  circle.setAttribute('r', '3');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute(
    'd',
    'M12 2.8l1.6 2.3 2.7-.7.7 2.7 2.6 1-.9 2.6 1.6 2.3-2.3 1.6.1 2.8-2.8.2-1.2 2.5-2.5-1.2' +
      '-2.5 1.2-1.2-2.5-2.8-.2.1-2.8-2.3-1.6 1.6-2.3-.9-2.6 2.6-1 .7-2.7 2.7.7z',
  );
  svg.append(circle, path);
  return svg;
}

function make(tag, className, i18nKey) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (i18nKey) node.dataset.i18n = i18nKey;
  return node;
}

/** Temos pasirinkimas: du radijo mygtukai, atrodantys kaip perjungiklis. */
function themeChooser() {
  const group = make('fieldset', 'st-group');
  group.append(make('legend', 'st-label', 'settings.theme'));
  const options = make('div', 'st-themes');
  for (const theme of THEMES) {
    const label = make('label', 'st-theme');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'tema';
    input.value = theme;
    input.checked = getTheme() === theme;
    input.addEventListener('change', () => setTheme(theme));
    label.append(input, make('span', '', `settings.${theme}`));
    options.append(label);
  }
  group.append(options);
  return group;
}

export const LANGS = ['lt', 'en'];

/**
 * Kalbos pasirinkimas: tokie pat du mygtukai kaip temos. Pakeitus kalbą siunčiamas įvykis
 * „voluntis:lang“ – jį gauna setupPage (layout.js) ir perpiešia puslapį nauja kalba.
 */
function languageChooser() {
  const group = make('fieldset', 'st-group');
  group.append(make('legend', 'st-label', 'settings.language'));
  const options = make('div', 'st-themes');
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
function tipsSwitch(page) {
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
      closePanel();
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

let closePanel = () => {};

/**
 * Sukuria nustatymų mygtuką ir jo langelį. Grąžina elementą, kurį dedame į viršų.
 * `page` – puslapio vardas (pagal jį žinome, ar čia yra patarimų).
 */
export function buildSettings(page) {
  const wrap = make('div', 'st');
  const button = make('button', 'st-btn');
  button.type = 'button';
  button.dataset.settingsToggle = '';
  button.dataset.i18nLabel = 'settings.open';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', 'nustatymai');
  button.append(gearIcon());

  const panel = make('div', 'st-panel');
  panel.id = 'nustatymai';
  panel.hidden = true;
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-labelledby', 'nustatymai-pavadinimas');
  const title = make('p', 'st-title', 'settings.title');
  title.id = 'nustatymai-pavadinimas';
  panel.append(title, languageChooser(), themeChooser());
  if (hasTips(page)) panel.append(tipsSwitch(page));

  const setOpen = (open) => {
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  closePanel = () => setOpen(false);

  button.addEventListener('click', () => {
    const open = panel.hidden;
    setOpen(open);
    if (open) panel.querySelector('input:checked, input')?.focus();
  });
  // Escape arba paspaudimas už langelio ribų jį uždaro.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      button.focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (!panel.hidden && !wrap.contains(event.target)) setOpen(false);
  });

  wrap.append(button, panel);
  return wrap;
}
