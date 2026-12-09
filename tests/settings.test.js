import { describe, expect, it } from 'vitest';
import { resolveTheme } from '../src/js/settings.js';
import { hasTips, placeBubble } from '../src/js/tips.js';

describe('resolveTheme', () => {
  it('grąžina pasirinktą temą', () => {
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });

  it('kol nepasirinkta arba reikšmė keista – šviesi', () => {
    expect(resolveTheme(null)).toBe('light');
    expect(resolveTheme('violetinė')).toBe('light');
  });
});

describe('patarimai', () => {
  it('kol kas yra tik mokytojo puslapiuose', () => {
    expect(hasTips('klases')).toBe(true);
    expect(hasTips('mokyklos-veiklos')).toBe(true);
    expect(hasTips('map')).toBe(false);
  });
});

describe('placeBubble', () => {
  const bubble = { width: 300, height: 150 };
  const view = { width: 400, height: 800 };

  it('debesėlį deda po elementu, jei telpa', () => {
    const rect = { top: 100, bottom: 140, left: 50, width: 100 };
    const spot = placeBubble(rect, bubble, view);
    expect(spot.below).toBe(true);
    expect(spot.top).toBe(154);
  });

  it('virš elemento, jei apačioje nėra vietos', () => {
    const rect = { top: 700, bottom: 740, left: 50, width: 100 };
    const spot = placeBubble(rect, bubble, view);
    expect(spot.below).toBe(false);
    expect(spot.top).toBe(700 - 14 - 150);
  });

  it('neišlenda už ekrano kraštų', () => {
    const rect = { top: 10, bottom: 50, left: 360, width: 40 };
    const spot = placeBubble(rect, bubble, view);
    expect(spot.left).toBe(400 - 300 - 12);
    expect(spot.arrow).toBeLessThanOrEqual(300 - 24);
  });

  it('labai aukštam elementui – ekrano apačioje, be rodyklės', () => {
    const rect = { top: 100, bottom: 760, left: 50, width: 300 };
    const spot = placeBubble(rect, bubble, view);
    expect(spot.top).toBe(800 - 150 - 12);
    expect(spot.arrowShown).toBe(false);
  });
});
