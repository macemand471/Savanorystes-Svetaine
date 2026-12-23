import { describe, expect, it } from 'vitest';
import { lightAt, pickLights } from '../src/js/cityLights.js';

// Pastatų tinklelis kas 200 m aplink du rajonus
const spots = [];
for (let x = -3000; x <= 3000; x += 200) {
  for (let z = -1500; z <= 1500; z += 200) spots.push([x, z, 400]);
}
const districts = [
  { name: 'Naujamiestis', p: [-1500, 0] },
  { name: 'Žvėrynas', p: [1500, 0] },
];

describe('žiburiai', () => {
  it('Naujamiestyje 2 žiburiai, Žvėryne 1', () => {
    const lights = pickLights(spots, districts);
    expect(lights).toHaveLength(3);
    expect(lights.filter((d) => d.p[0] < 0)).toHaveLength(2);
  });

  it('tarp žiburių bent 1 km', () => {
    const lights = pickLights(spots, districts);
    for (const a of lights) {
      for (const b of lights) {
        if (a !== b)
          expect(Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it('neparenka mažų pastatų', () => {
    const tiny = spots.map((s) => [s[0], s[1], 50]);
    expect(pickLights(tiny, districts)).toHaveLength(0);
  });

  it('viduryje šviečia stipriausiai, už spindulio – nešviečia', () => {
    const lights = [{ p: [0, 0], radius: 200, phase: 0.4 }];
    expect(lightAt(0, 0, lights)).toEqual([1, 0.4]);
    expect(lightAt(160, 0, lights)[0]).toBeCloseTo(0.44, 1);
    expect(lightAt(201, 0, lights)).toEqual([0, 0]);
  });
});
