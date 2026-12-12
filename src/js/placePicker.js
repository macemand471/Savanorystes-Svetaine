// Organizacijos formoje (/organizacija/nauja-veikla): veiklos vietos pažymėjimas žemėlapyje.
// Paspaudus žemėlapyje atsiranda taškas (jį galima patempti), o jo koordinatės įrašomos
// į paslėptus laukus lat ir lng. Mokinio 3D žemėlapyje veikla bus rodoma būtent ten.
// Su klaviatūra: rodyklėmis pastumti žemėlapį ir paspausti „Pažymėti žemėlapio viduryje“.
// Įrašius adresą, taškas pats atsiranda adreso vietoje (findAddress, serveris /api/organizacija/adresas.php).
import { t } from './i18n.js';
import { DISTRICT_CENTERS, isInVilnius, pointInRing } from './cityData.js';

/**
 * Paruošia vietos pasirinkimą. `box` – [data-place] blokas formoje, `getLang` – dabartinė kalba.
 * Grąžina { setPlace, showDistrict, findAddress, render } – juos kviečia organizationNew.js.
 */
export function setupPlacePicker(box, getLang) {
  const form = box.closest('form');
  const status = box.querySelector('[data-place-status]');
  const clear = box.querySelector('[data-place-clear]');
  const center = box.querySelector('[data-place-center]');
  let map = null;
  let marker = null;
  let mapFailed = false;
  let MarkerClass = null;
  // Adreso paieškos būsena: null, 'searching', 'found', 'notFound' arba 'failed' (rodoma po žemėlapiu).
  let search = null;
  let searchId = 0; // kad pavėlavęs senesnio adreso atsakymas neperrašytų naujesnio

  const current = () => {
    const lat = Number.parseFloat(form.elements.lat.value);
    const lng = Number.parseFloat(form.elements.lng.value);
    return isInVilnius(lat, lng) ? { lat, lng } : null;
  };

  /** Kurį tekstą rodyti po žemėlapiu. */
  function statusKey(place) {
    if (mapFailed) return 'nv.placeNoMap';
    if (search === 'searching') return 'nv.placeSearching';
    if (search === 'notFound') return 'nv.placeNotFound';
    if (search === 'failed') return 'nv.placeSearchFailed';
    if (place) return search === 'found' ? 'nv.placeFound' : 'nv.placeSet';
    return 'nv.placeEmpty';
  }

  function render() {
    const place = current();
    const language = getLang();
    status.textContent = t(statusKey(place), language);
    clear.hidden = !place;
    center.hidden = mapFailed;
    if (!map) return;
    if (place && !marker) {
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent');
      marker = new MarkerClass({ color: accent.trim() || 'gold', draggable: true });
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat();
        setPlace(lat, lng);
      });
    }
    if (place) marker.setLngLat([place.lng, place.lat]).addTo(map);
    else marker?.remove();
  }

  /** Įrašo tašką į formą (6 skaičiai po kablelio – maždaug 10 cm tikslumu). */
  function setPlace(lat, lng) {
    if (search !== 'searching') search = null;
    // Kol kas veiklos tik Vilniaus mieste (ne rajone), todėl tikriname ir miesto ribą.
    const ring = map?.cityOutline?.coordinates[0];
    const ok = isInVilnius(lat, lng) && (!ring || pointInRing(lng, lat, ring));
    form.elements.lat.value = ok ? lat.toFixed(6) : '';
    form.elements.lng.value = ok ? lng.toFixed(6) : '';
    render();
  }

  /**
   * Suranda adreso vietą ir ten padeda tašką (žemėlapis nuskrenda į jį).
   * Kviečiama, kai organizacija baigia rašyti adresą (lauko „change“ įvykis), ne po kiekvienos raidės.
   */
  async function findAddress(address) {
    const text = address.trim();
    const id = ++searchId;
    if (text.length < 3) {
      search = null;
      render();
      return;
    }
    search = 'searching';
    render();
    let point = null;
    let failed = false; // paieška neveikė (ne „nerado“, o serveris ar paieška neatsakė)
    try {
      const response = await fetch(`/api/organizacija/adresas.php?q=${encodeURIComponent(text)}`, {
        credentials: 'same-origin',
      });
      const data = await response.json();
      if (data.ok) point = { lat: data.lat, lng: data.lng };
      else failed = response.status !== 404;
    } catch {
      failed = true; // serveris neatsakė – organizacija tašką gali pažymėti pati
    }
    if (id !== searchId) return; // jau rašomas kitas adresas
    if (point) setPlace(point.lat, point.lng);
    // Jei adresas už miesto ribos, setPlace jo neįrašo – tada sakome, kad nerado.
    if (failed) search = 'failed';
    else search = point && current() ? 'found' : 'notFound';
    if (search === 'found') map?.flyTo({ center: [point.lng, point.lat], zoom: 16, pitch: 45 });
    render();
  }

  /** Pasirinkus rajoną, žemėlapis nuskrenda į jį (jei taškas dar nepažymėtas). */
  function showDistrict(key) {
    const point = DISTRICT_CENTERS[key];
    if (!map || !point || current()) return;
    map.flyTo({ center: [point[1], point[0]], zoom: 14, pitch: 45 });
  }

  clear.addEventListener('click', () => setPlace(Number.NaN, Number.NaN));
  center.addEventListener('click', () => {
    if (!map) return;
    const { lat, lng } = map.getCenter();
    setPlace(lat, lng);
  });

  // Žemėlapio biblioteka didelė, todėl ją įkeliame tik šiame puslapyje ir tik kai jos reikia.
  import('./cityMap.js')
    .then(async ({ createCityMap, Marker }) => {
      MarkerClass = Marker;
      map = await createCityMap(box.querySelector('[data-place-map]'), { pitch: 35, zoom: 11 });
      map.on('click', (event) => setPlace(event.lngLat.lat, event.lngLat.lng));
      const place = current();
      if (place) map.jumpTo({ center: [place.lng, place.lat], zoom: 15 });
      else showDistrict(form.elements.district.value);
      render();
    })
    .catch(() => {
      mapFailed = true;
      box.querySelector('[data-place-map]').hidden = true;
      render();
    });

  render();
  return { setPlace, showDistrict, findAddress, render };
}
