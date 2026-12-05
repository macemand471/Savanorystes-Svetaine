import { describe, expect, it } from 'vitest';
import { filterOpportunities, formatDate, uniqueValues } from '../src/js/filter.js';
import { opportunities } from '../src/data/opportunities.js';

describe('filterOpportunities', () => {
  it('be filtrų grąžina visas veiklas, surikiuotas pagal datą', () => {
    const result = filterOpportunities(opportunities);
    expect(result).toHaveLength(opportunities.length);
    const dates = result.map((item) => item.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('filtruoja pagal miestą', () => {
    const result = filterOpportunities(opportunities, { city: 'Vilnius' });
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((item) => item.city === 'Vilnius')).toBe(true);
  });

  it('filtruoja pagal kategoriją ir paiešką be raidžių dydžio', () => {
    const result = filterOpportunities(opportunities, { category: 'Gyvūnai', query: 'ŠUNIS' });
    expect(result.map((item) => item.id)).toEqual([2]);
  });

  it('grąžina tuščią sąrašą, kai nieko nerasta', () => {
    expect(filterOpportunities(opportunities, { query: 'nėra tokio' })).toEqual([]);
  });

  it('nekeičia pradinio masyvo', () => {
    const copy = [...opportunities];
    filterOpportunities(opportunities);
    expect(opportunities).toEqual(copy);
  });
});

describe('uniqueValues', () => {
  it('grąžina unikalius miestus', () => {
    expect(uniqueValues(opportunities, 'city')).toEqual(['Kaunas', 'Klaipėda', 'Vilnius']);
  });
});

describe('formatDate', () => {
  it('formatuoja datą lietuviškai', () => {
    expect(formatDate('2026-12-19')).toContain('2026');
    expect(formatDate('2026-12-19')).toContain('19');
  });
});
