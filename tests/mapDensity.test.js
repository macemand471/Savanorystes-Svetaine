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

  it('be veiklų – šviesiausias lygis, daugiausia turintis rajonas – tamsiausias', () => {
    expect(densityLevel(0, 10)).toBe(0);
    expect(densityLevel(undefined, 0)).toBe(0);
    expect(densityLevel(10, 10)).toBe(4);
    expect(densityLevel(1, 10)).toBe(1);
    expect(densityLevel(5, 10)).toBe(2);
    expect(densityLevel(8, 10)).toBe(4);
  });
});
