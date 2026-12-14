import { describe, expect, it } from 'vitest';
import { pickDots } from '../src/js/cityDots.js';

// Pastatų tinklelis kas 200 m aplink du rajonus
const spots = [];
for (let x = -3000; x <= 3000; x += 200) {
  for (let z = -1500; z <= 1500; z += 200) spots.push([x, z, 10, 400]);
}
const districts = [
  { name: 'Naujamiestis', p: [-1500, 0] },
  { name: 'Žvėrynas', p: [1500, 0] },
];

describe('pulsuojantys taškai', () => {
  it('Naujamiestyje 2 taškai, Žvėryne 1', () => {
    const dots = pickDots(spots, districts);
    expect(dots).toHaveLength(3);
    expect(dots.filter((d) => d.p[0] < 0)).toHaveLength(2);
  });

  it('tarp taškų bent 1 km', () => {
    const dots = pickDots(spots, districts);
    for (const a of dots) {
      for (const b of dots) {
        if (a !== b)
          expect(Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1])).toBeGreaterThanOrEqual(1000);
      }
    }
  });

  it('nededa ant mažų pastatų', () => {
    const tiny = spots.map((s) => [s[0], s[1], s[2], 50]);
    expect(pickDots(tiny, districts)).toHaveLength(0);
  });
});
