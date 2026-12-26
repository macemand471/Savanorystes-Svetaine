// Detalaus žemėlapio stilius turi būti teisingas MapLibre stilius (kitaip žemėlapis nepasirodytų).
// Tikrina oficialus MapLibre stiliaus tikrintuvas (ateina kartu su maplibre-gl).
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { detailedStyle, TILES_PATH } from '../src/js/detailedMapStyle.js';

describe('detailedStyle', () => {
  const style = detailedStyle('https://voluntis.lt', [24.95, 54.56, 25.5, 54.84]);

  it('be klaidų', () => {
    expect(validateStyleMin(style)).toEqual([]);
  });

  it('plytelės ir šriftai – tik iš mūsų serverio', () => {
    expect(style.sources.osm.tiles).toEqual([`https://voluntis.lt${TILES_PATH}/{z}/{x}/{y}.pbf`]);
    expect(style.glyphs.startsWith('https://voluntis.lt/zemelapis/fonts/')).toBe(true);
  });

  it('pastatai – 3D', () => {
    expect(style.layers.find((layer) => layer.id === 'buildings').type).toBe('fill-extrusion');
  });
});

describe('detailedStyle tik miestui', () => {
  const outline = {
    type: 'Polygon',
    coordinates: [
      [
        [25.1, 54.6],
        [25.4, 54.6],
        [25.4, 54.8],
        [25.1, 54.8],
        [25.1, 54.6],
      ],
    ],
  };
  const style = detailedStyle('https://voluntis.lt', [24.95, 54.56, 25.5, 54.84], outline);

  it('be klaidų', () => {
    expect(validateStyleMin(style)).toEqual([]);
  });

  it('uždanga už miesto – po pastatais', () => {
    const ids = style.layers.map((layer) => layer.id);
    expect(ids.indexOf('outside')).toBeLessThan(ids.indexOf('buildings'));
    expect(ids).toContain('city-edge');
  });

  it('pastatai ir užrašai tik mieste', () => {
    const buildings = style.layers.find((layer) => layer.id === 'buildings');
    expect(JSON.stringify(buildings.filter)).toContain('distance');
  });

  it('paruoštose plytelėse pastatų lėtai netikrina, o versija įrašoma į adresą', () => {
    const tiles = { builtAt: '2027-01', cityBuildings: true };
    const ready = detailedStyle('https://voluntis.lt', [24.95, 54.56, 25.5, 54.84], outline, tiles);
    expect(validateStyleMin(ready)).toEqual([]);
    expect(JSON.stringify(ready.layers)).not.toContain('distance');
    expect(ready.sources.osm.tiles[0]).toMatch(/\.pbf\?v=2027-01$/);
  });
});
