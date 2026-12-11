import { describe, expect, it } from 'vitest';
import { countByDistrict, densityLevel } from '../src/js/mapDensity.js';

describe('rajonų žemėlapio tankis', () => {
  it('suskaičiuoja veiklas pagal rajoną', () => {
    const items = [
      { district: 'antakalnis' },
      { district: 'antakalnis' },
      { district: 'rasos' },
      {},
    ];
    expect(countByDistrict(items)).toEqual({ antakalnis: 2, rasos: 1 });
  });

  it('0 veiklų – šviesiausia spalva, 1–4 – vis tamsesnė, nuo 5 – tamsiausia', () => {
    expect(densityLevel(0)).toBe(0);
    expect(densityLevel(undefined)).toBe(0);
    expect(densityLevel(1)).toBe(1);
    expect(densityLevel(3)).toBe(3);
    expect(densityLevel(5)).toBe(5);
    expect(densityLevel(12)).toBe(5);
  });
});
