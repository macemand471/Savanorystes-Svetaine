// Adreso paieška (geokodavimas): „Aguonų g. 9“ -> taškas žemėlapyje.
// Naudoja „Nominatim“ – nemokamą OpenStreetMap adresų paiešką (tie patys duomenys kaip mūsų žemėlapio).
// Kviečia naršyklė tiesiogiai (Hostinger serveris Nominatim pasiekti negalėjo), todėl adresas įrašytas
// į CSP (public/.htaccess, connect-src). Siunčiamas tik veiklos adresas, jokių asmens duomenų.
// Nominatim taisyklės: ne dažniau nei 1 užklausa per sekundę, todėl ieškome tik pabaigus rašyti adresą.
import { VILNIUS_BOUNDS } from './cityData.js';

export const GEOCODE_URL = 'https://nominatim.openstreetmap.org/search';

/**
 * Sutvarko adresą paieškai: „Aguonu g. 9-29“ -> { street: 'Aguonu g.', house: '9' }.
 * Buto numerį (-29, „butas 3“, „bt. 3“), pašto kodą ir „Vilnius“ nuimame – paieška jų nesupranta.
 */
export function splitAddress(address) {
  let text = address.replace(/\s+/g, ' ').trim();
  text = text.replace(/,?\s*(LT-?)?\d{5}\b/i, ''); // pašto kodas
  text = text.replace(/,?\s*vilni(us|aus|uje)\b.*$/i, ''); // miestas
  text = text.replace(/,?\s*(butas|bt\.?|but\.)\s*\d+\w*$/i, ''); // „butas 3“
  const match = /^(.*?\D)\s*(\d+[a-zA-Z]?)(\s*[-/]\s*\d+\w*)?\s*$/.exec(text);
  if (match) return { street: match[1].replace(/[\s,]+$/, ''), house: match[2] };
  return { street: text.replace(/[\s,]+$/, ''), house: '' };
}

/** Paieškos būdai iš eilės: visas adresas, gatvė ir miestas atskirai, galiausiai tik gatvė. */
export function searchAttempts(address) {
  const { street, house } = splitAddress(address);
  const full = `${street} ${house}`.trim();
  const attempts = [{ q: `${full}, Vilnius` }, { street: full, city: 'Vilnius' }];
  if (house) attempts.push({ street, city: 'Vilnius' });
  return attempts;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Viena paieška. Grąžina { lat, lng } arba null (nerado). Jei paieška neatsako – išmeta klaidą. */
async function search(params) {
  const b = VILNIUS_BOUNDS;
  const query = new URLSearchParams({
    ...params,
    format: 'jsonv2',
    limit: '1',
    countrycodes: 'lt',
    viewbox: `${b.minLng},${b.maxLat},${b.maxLng},${b.minLat}`,
    bounded: '1', // ieškoti tik Vilniaus ribose
    'accept-language': 'lt',
  });
  const response = await fetch(`${GEOCODE_URL}?${query}`);
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const results = await response.json();
  const first = results[0];
  return first ? { lat: Number(first.lat), lng: Number(first.lon) } : null;
}

/**
 * Suranda adreso vietą Vilniuje. Grąžina { lat, lng } arba null, jei nerado.
 * Jei paieška iš viso neatsako (nėra interneto ir pan.), išmeta klaidą.
 */
export async function geocodeAddress(address) {
  const attempts = searchAttempts(address);
  for (const [index, params] of attempts.entries()) {
    if (index > 0) await wait(1100); // Nominatim: ne dažniau nei 1 užklausa per sekundę
    const point = await search(params);
    if (point) return point;
  }
  return null;
}
