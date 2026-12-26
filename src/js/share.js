// „Dalintis“: mokinys nusiunčia veiklą draugams. Telefone atsidaro įprastas dalinimosi langas
// (Messenger, Instagram, SMS...), o kur jo nėra – nukopijuojama nuoroda.
// Siunčiame tik viešą veiklos informaciją, nieko apie patį mokinį.
import { t } from './i18n.js';
import { flashStatus } from './layout.js';
import { formatDate } from './filter.js';
import { safeNextPath } from './auth.js';

/** Veiklos nuoroda. Visada į viešą puslapį, nes draugas gali būti neprisijungęs. */
export function activityUrl(id, origin = globalThis.location.origin) {
  return `${origin}/veiklos?veikla=${id}`;
}

/** Veiklos ID iš adreso (veiklos?veikla=5) arba null, jei jo nėra ar jis netinkamas. */
export function readActivityParam(search) {
  const value = new URLSearchParams(search).get('veikla') ?? '';
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}

/** Veiklos ID iš prisijungimo ar registracijos next (/mokinys/veiklos?veikla=5) arba null. */
export function activityFromNext(next) {
  const [pathname, query = ''] = safeNextPath(next).split('?');
  return pathname === '/mokinys/veiklos' ? readActivityParam(query) : null;
}

/**
 * Pasidalija veikla. Grąžina 'shared', 'cancelled' (žmogus uždarė dalinimosi langą),
 * 'copied' arba 'failed' (nepavyko nei pasidalyti, nei nukopijuoti).
 */
export async function shareActivity(item, lang, nav = globalThis.navigator) {
  const url = activityUrl(item.id);
  const title = item.title[lang];
  if (nav.share) {
    try {
      await nav.share({
        title,
        text: `${title}, ${formatDate(item.date, lang)}, ${item.time}`,
        url,
      });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      // Kitos klaidos (pvz. naršyklė neleidžia dalintis) – bandome kopijuoti.
    }
  }
  try {
    await nav.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** Pasidalija ir parodo, kaip pavyko. Nepavykus parodo pačią nuorodą, kad ją būtų galima pažymėti. */
export async function shareWithStatus(item, lang, status) {
  const result = await shareActivity(item, lang);
  if (result === 'copied') flashStatus(status, t('acts.shareCopied', lang));
  if (result === 'failed') {
    flashStatus(status, `${t('acts.shareFailed', lang)} ${activityUrl(item.id)}`, 30000);
  }
}
