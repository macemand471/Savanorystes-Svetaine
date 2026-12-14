// Apylinkės aplink miestą žemėlapyje: dėmės neturi užlįsti į miestą ir turi atrodyti kas kartą vienodai.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pointInRing } from '../src/js/cityData.js';
import { buildSurroundings } from '../src/js/mapSurroundings.js';

const outline = JSON.parse(readFileSync('public/zemelapis/vilniaus-ribos.json', 'utf8'));
const city = outline.coordinates[0];

describe('Žemėlapio apylinkės', () => {
  const surroundings = buildSurroundings(outline);

  it('yra miškų, laukų, upių ir kelių', () => {
    const kinds = new Set(surroundings.areas.features.map((f) => f.properties.kind));
    expect([...kinds].sort()).toEqual(['field', 'forest', 'village']);
    expect(surroundings.rivers.features).toHaveLength(3);
    expect(surroundings.roads.features.length).toBeGreaterThan(3);
  });

  it('nė viena dėmė neužlenda į miestą', () => {
    for (const feature of surroundings.areas.features) {
      for (const [lng, lat] of feature.geometry.coordinates[0]) {
        expect(pointInRing(lng, lat, city)).toBe(false);
      }
    }
  });

  it('kas kartą sugeneruojama vienodai', () => {
    expect(buildSurroundings(outline)).toEqual(surroundings);
  });
});
