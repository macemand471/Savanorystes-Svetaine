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
