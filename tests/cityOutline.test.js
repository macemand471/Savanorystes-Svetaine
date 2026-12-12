// Miesto riba: taškas mieste ar ne (organizacija gali pažymėti veiklą tik Vilniaus mieste).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pointInRing, ringBounds } from '../src/js/cityData.js';

const ring = JSON.parse(readFileSync('public/zemelapis/vilniaus-ribos.json', 'utf8'))
  .coordinates[0];

describe('Vilniaus miesto riba', () => {
  it('Katedros aikštė ir Vingio parkas – mieste', () => {
    expect(pointInRing(25.2875, 54.6858, ring)).toBe(true);
    expect(pointInRing(25.2425, 54.6835, ring)).toBe(true);
  });

  it('Nemenčinė ir Maišiagala – ne mieste (Vilniaus rajonas)', () => {
    expect(pointInRing(25.4747, 54.8493, ring)).toBe(false);
    expect(pointInRing(25.0592, 54.8697, ring)).toBe(false);
  });

  it('ribos – apie Vilnių', () => {
    const [[west, south], [east, north]] = ringBounds(ring);
    expect(west).toBeGreaterThan(24.9);
    expect(east).toBeLessThan(25.6);
    expect(south).toBeGreaterThan(54.5);
    expect(north).toBeLessThan(54.9);
  });
});
