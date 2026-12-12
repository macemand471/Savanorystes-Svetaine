// Mokinio 3D žemėlapis: kur padedamas smeigtukas, žemėlapio taškai ir burbulo žiedo spalvos.
import { describe, expect, it } from 'vitest';
import {
  activityFeatures,
  activityPosition,
  addDays,
  categoryMix,
  filterByCategories,
  hasExactPlace,
  sampleToActivity,
} from '../src/js/mapActivities.js';
import { DISTRICT_CENTERS, isInVilnius, toLngLat, toXZ } from '../src/js/cityData.js';
import { sampleMapActivities } from '../src/data/sampleMapActivities.js';
import { districts } from '../src/data/catalog.js';

describe('activityPosition', () => {
  it('naudoja organizacijos pažymėtą tašką', () => {
    expect(activityPosition({ id: 1, district: 'zverynas', lat: 54.6829, lng: 25.2385 })).toEqual([
      25.2385, 54.6829,
    ]);
  });

  it('be taško – rajono viduryje, netoli centro ir kaskart toje pačioje vietoje', () => {
    const item = { id: 7, district: 'antakalnis', lat: null, lng: null };
    const [lng, lat] = activityPosition(item);
    const [cLat, cLng] = DISTRICT_CENTERS.antakalnis;
    expect(Math.abs(lat - cLat)).toBeLessThan(0.01);
    expect(Math.abs(lng - cLng)).toBeLessThan(0.015);
    expect(activityPosition(item)).toEqual([lng, lat]);
  });

  it('taškas už Vilniaus ribų nepriimamas – tada rajono vidurys', () => {
    const item = { id: 3, district: 'senamiestis', lat: 51.5, lng: -0.12 };
    expect(hasExactPlace(item)).toBe(false);
    expect(isInVilnius(...activityPosition(item).reverse())).toBe(true);
  });

  it('nežinomas rajonas ir be taško – null', () => {
    expect(activityPosition({ id: 1, district: 'kaunas' })).toBeNull();
  });
});

describe('activityFeatures', () => {
  it('veikla -> GeoJSON taškas su ID ir sritimi', () => {
    const [feature] = activityFeatures([
      { item: { id: 5, category: 'sport' }, position: [25.28, 54.68] },
    ]);
    expect(feature.properties).toEqual({ id: '5', category: 'sport' });
    expect(feature.geometry).toEqual({ type: 'Point', coordinates: [25.28, 54.68] });
  });
});

describe('categoryMix', () => {
  it('žiedą dalija pagal veiklų skaičių', () => {
    expect(categoryMix({ social: 1, sport: 3, point_count: 4 })).toBe(
      'conic-gradient(var(--area-social) 0.0% 25.0%, var(--area-sport) 25.0% 100.0%)',
    );
  });

  it('be sričių – geltonas', () => {
    expect(categoryMix({})).toBe('var(--color-accent)');
  });
});

describe('pavyzdinės veiklos', () => {
  it('datos skaičiuojamos nuo šiandien', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    const item = sampleToActivity(sampleMapActivities[0], '2026-12-12');
    expect(item.date).toBe(addDays('2026-12-12', sampleMapActivities[0].daysFromNow));
    expect(item.sample).toBe(true);
  });

  it('visos turi tikrą rajoną ir tašką Vilniuje', () => {
    for (const sample of sampleMapActivities) {
      expect(districts[sample.district]).toBeDefined();
      expect(hasExactPlace(sample)).toBe(true);
    }
  });

  it('sričių filtras', () => {
    const items = [{ category: 'sport' }, { category: 'animals' }];
    expect(filterByCategories(items, [])).toHaveLength(2);
    expect(filterByCategories(items, ['sport'])).toEqual([{ category: 'sport' }]);
  });
});

describe('cityData', () => {
  it('kiekvienas rajonas turi vidurio tašką', () => {
    expect(Object.keys(DISTRICT_CENTERS).sort()).toEqual(Object.keys(districts).sort());
  });

  it('metrai ir koordinatės verčiami abiem kryptimis', () => {
    const [x, z] = toXZ(54.7, 25.3);
    const [lng, lat] = toLngLat(x, z);
    expect(lat).toBeCloseTo(54.7, 6);
    expect(lng).toBeCloseTo(25.3, 6);
  });
});
