import { describe, expect, it } from 'vitest';
import { scrollShare } from '../src/js/scroll-progress.js';

describe('scrollShare', () => {
  it('puslapio viršuje – 0, apačioje – 1', () => {
    expect(scrollShare(0, 3000, 1000)).toBe(0);
    expect(scrollShare(2000, 3000, 1000)).toBe(1);
  });

  it('per vidurį – pusė', () => {
    expect(scrollShare(1000, 3000, 1000)).toBe(0.5);
  });

  it('neišeina už 0–1 ribų', () => {
    expect(scrollShare(-50, 3000, 1000)).toBe(0);
    expect(scrollShare(2500, 3000, 1000)).toBe(1);
  });

  it('trumpas puslapis be slinkimo – 0', () => {
    expect(scrollShare(0, 800, 1000)).toBe(0);
  });
});
