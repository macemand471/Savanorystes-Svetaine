// Mygtukas „Parsisiųsti Voluntis“ meniu skydelyje: naršyklė įdiegia svetainę kaip programėlę,
// ir kompiuterio darbalaukyje ar telefono ekrane atsiranda Voluntis ikona (public/manifest.webmanifest).
// Įdiegti gali tik pati naršyklė. Chrome ir Edge leidžia jos paprašyti (beforeinstallprompt),
// kitose parodome, kaip tai padaryti ranka.
import { getLang, t } from './i18n.js';

/** Naršyklės leidimas parodyti įdiegimo langą. Tinka vienam kartui. */
let installEvent = null;

globalThis.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault(); // naršyklė nerodo savo juostos, langą atidaro mūsų mygtukas
  installEvent = event;
});

/** Ar svetainė jau atidaryta iš ikonos (atskirame lange)? */
export function isInstalledWindow(win = globalThis) {
  return Boolean(
    win.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone,
  );
}

/** Kurį paaiškinimą rodyti, kai naršyklė įdiegimo lango neduoda. */
export function manualHintKey(win = globalThis) {
  const { userAgent = '', platform = '', maxTouchPoints = 0 } = win.navigator ?? {};
  // Naujesni iPad prisistato kaip „MacIntel“, bet turi lietimui jautrų ekraną
  const isApplePhone =
    /iPhone|iPad|iPod/.test(userAgent) || (platform === 'MacIntel' && maxTouchPoints > 1);
  if (isApplePhone) return 'install.hint.ios';
  if ('onbeforeinstallprompt' in win) return 'install.hint.menu';
  return 'install.hint.other';
}

function make(tag, className, i18nKey) {
  const node = document.createElement(tag);
  node.className = className;
  if (i18nKey) node.dataset.i18n = i18nKey;
  return node;
}

/** Rodo pranešimą po mygtuku. data-i18n lieka, kad pakeitus kalbą tekstas irgi pasikeistų. */
function showStatus(status, key) {
  status.dataset.i18n = key;
  status.textContent = t(key, getLang());
}

/** Atidaro naršyklės įdiegimo langą, o jei jo nėra – paaiškina, ką daryti. */
async function install(status) {
  if (!installEvent) {
    showStatus(status, manualHintKey());
    return;
  }
  const event = installEvent;
  installEvent = null;
  await event.prompt();
}

/** Skiltis su mygtuku, kurią layout.js įdeda į meniu skydelį virš nustatymų. */
export function buildInstall(downloadIcon) {
  const section = make('div', 'st-install');
  section.hidden = isInstalledWindow();

  const button = make('button', 'h-btn h-btn-small h-btn-green st-install-btn');
  button.type = 'button';
  button.append(downloadIcon, make('span', '', 'install.button'));

  const status = make('p', 'st-install-text', 'install.about');
  status.setAttribute('role', 'status');

  button.addEventListener('click', () => install(status));
  globalThis.addEventListener('appinstalled', () => showStatus(status, 'install.done'));

  section.append(button, status);
  return section;
}
