// Pranešimas apie slapukus puslapio apačioje.
// Svetainė naudoja tik būtinus slapukus (prisijungimo sesiją) ir naršyklės atmintį
// (kalba, pažymėtos veiklos). Sekimo ir reklamos slapukų nėra, todėl sutikimo
// klausti nereikia – tik pranešame ir leidžiame pranešimą uždaryti mygtuku „Supratau“.
import { browserStorage } from './storage.js';

/** Sukuria elementą su klase (be importo iš layout.js, kad nebūtų ciklo). */
function el(tag, className = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** Raktas naršyklės atmintyje: ar lankytojas jau paspaudė „Supratau“. */
export const COOKIE_NOTICE_KEY = 'voluntis-cookies-ok';

/** Ar rodyti pranešimą? Taip, kol lankytojas jo neuždarė. */
export function shouldShowCookieNotice(storage = browserStorage()) {
  try {
    return storage?.getItem(COOKIE_NOTICE_KEY) !== '1';
  } catch {
    // Kai kurios naršyklės (privatus režimas) neleidžia skaityti atminties – tada rodome.
    return true;
  }
}

/** Įsimena, kad pranešimas uždarytas, kad jis nebesirodytų kituose puslapiuose. */
export function rememberCookieNotice(storage = browserStorage()) {
  try {
    storage?.setItem(COOKIE_NOTICE_KEY, '1');
  } catch {
    // Jei atmintis neprieinama, pranešimas tiesiog vėl pasirodys kitame puslapyje.
  }
}

/**
 * Prideda pranešimą į puslapio apačią. Tekstus išverčia applyTranslations (data-i18n),
 * todėl šią funkciją reikia kviesti prieš verčiant puslapį.
 */
export function setupCookieNotice(storage = browserStorage()) {
  if (!shouldShowCookieNotice(storage)) return null;

  const notice = el('section', 'h-cookies');
  notice.dataset.i18nLabel = 'cookies.label';

  const text = el('p', 'h-cookies-text');
  const message = el('span');
  message.dataset.i18n = 'cookies.text';
  const more = el('a', 'h-cookies-more');
  more.href = '/privatumas#slapukai';
  more.dataset.i18n = 'cookies.more';
  text.append(message, ' ', more);

  const ok = el('button', 'h-btn h-btn-yellow h-cookies-ok');
  ok.type = 'button';
  ok.dataset.i18n = 'cookies.ok';
  ok.addEventListener('click', () => {
    rememberCookieNotice(storage);
    notice.remove();
  });

  notice.append(text, ok);
  document.body.append(notice);
  return notice;
}
