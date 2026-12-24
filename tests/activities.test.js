import { describe, expect, it } from 'vitest';
import {
  addDays,
  countActiveFilters,
  durationGroup,
  filterActivities,
  matchesWhen,
  sortActivities,
} from '../src/js/filter.js';
import { opportunities } from './fixtures/opportunities.js';
import { categories } from '../src/data/catalog.js';
import { shortMonth } from '../src/js/ticket.js';

// 2026-12-07 yra pirmadienis.
const MONDAY = '2026-12-07';

describe('datos', () => {
  it('prideda dienas per mėnesio ribą', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  it('„šiandien“ ir „šią savaitę“', () => {
    expect(matchesWhen(MONDAY, 'today', MONDAY)).toBe(true);
    expect(matchesWhen('2026-12-08', 'today', MONDAY)).toBe(false);
    expect(matchesWhen('2026-12-13', 'week', MONDAY)).toBe(true);
    expect(matchesWhen('2026-12-14', 'week', MONDAY)).toBe(false);
  });

  it('„šį savaitgalį“ – artimiausias šeštadienis ir sekmadienis', () => {
    expect(matchesWhen('2026-12-12', 'weekend', MONDAY)).toBe(true);
    expect(matchesWhen('2026-12-13', 'weekend', MONDAY)).toBe(true);
    expect(matchesWhen('2026-12-11', 'weekend', MONDAY)).toBe(false);
    // Sekmadienį „savaitgalis“ – tai šiandien
    expect(matchesWhen('2026-12-13', 'weekend', '2026-12-13')).toBe(true);
    expect(matchesWhen('2026-12-19', 'weekend', '2026-12-13')).toBe(false);
  });

  it('„šį mėnesį“ ir praeities veiklos', () => {
    expect(matchesWhen('2026-12-31', 'month', MONDAY)).toBe(true);
    expect(matchesWhen('2027-01-01', 'month', MONDAY)).toBe(false);
    expect(matchesWhen('2026-12-01', 'month', MONDAY)).toBe(false);
    expect(matchesWhen('2020-01-01', '', MONDAY)).toBe(true);
  });
});

describe('filterActivities', () => {
  it('be filtrų grąžina viską', () => {
    expect(filterActivities(opportunities, {}, 'lt', MONDAY)).toHaveLength(opportunities.length);
  });

  it('kelios sritys veikia kaip „arba“', () => {
    const result = filterActivities(opportunities, { categories: ['animals', 'sport'] });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((i) => ['animals', 'sport'].includes(i.category))).toBe(true);
  });

  it('trukmė ir tik patikrintos', () => {
    expect(durationGroup(2)).toBe('short');
    expect(durationGroup(3)).toBe('medium');
    expect(durationGroup(6)).toBe('day');
    const result = filterActivities(opportunities, { duration: 'day', verifiedOnly: true });
    expect(result.every((i) => i.hours > 4 && i.verified)).toBe(true);
  });

  it('tik išsaugotos, kartu su kitais filtrais', () => {
    const [first, second] = opportunities;
    const savedIds = new Set([first.id, second.id, 9999]);
    const ids = (filters) => filterActivities(opportunities, filters).map((i) => i.id);
    expect(ids({ savedIds }).sort()).toEqual([first.id, second.id].sort());
    expect(ids({ savedIds, query: first.title.lt })).toEqual([first.id]);
    expect(ids({ savedIds: new Set() })).toEqual([]);
    expect(ids({ savedIds: null })).toHaveLength(opportunities.length);
  });

  it('skaičiuoja pasirinktus filtrus', () => {
    expect(countActiveFilters({ categories: ['a', 'b'], when: 'today', verifiedOnly: true })).toBe(
      4,
    );
    expect(countActiveFilters({})).toBe(0);
  });
});

describe('sortActivities', () => {
  it('rikiuoja pagal valandas ir naujumą, nekeisdama originalo', () => {
    const copy = [...opportunities];
    const byHours = sortActivities(opportunities, 'hours');
    expect(byHours[0].hours).toBe(Math.max(...opportunities.map((i) => i.hours)));
    expect(sortActivities(opportunities, 'newest')[0].id).toBe(
      Math.max(...opportunities.map((i) => i.id)),
    );
    expect(opportunities).toEqual(copy);
  });
});

describe('veiklų duomenys', () => {
  it('kiekviena veikla turi laiką, vietas, adresą ir žinomą sritį', () => {
    for (const item of opportunities) {
      expect(item.time).toMatch(/^\d{2}:\d{2}$/);
      expect(item.spots).toBeGreaterThan(0);
      expect(item.address).toBeTruthy();
      expect(categories[item.category]).toBeDefined();
    }
  });

  it('trumpi mėnesių pavadinimai', () => {
    expect(shortMonth('2026-12-19', 'lt')).toBe('GRUOD');
    expect(shortMonth('2026-12-19', 'en')).toBe('DEC');
  });
});
