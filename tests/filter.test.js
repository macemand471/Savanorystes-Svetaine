import { describe, expect, it } from 'vitest';
import { catalogOptions, filterOpportunities, formatDate } from '../src/js/filter.js';
import { opportunities } from './fixtures/opportunities.js';
import { districts } from '../src/data/catalog.js';

describe('filterOpportunities', () => {
  it('be filtrų grąžina visas veiklas, surikiuotas pagal datą', () => {
    const result = filterOpportunities(opportunities);
    expect(result).toHaveLength(opportunities.length);
    const dates = result.map((item) => item.date);
    expect(dates).toEqual([...dates].sort());
  });

  it('filtruoja pagal rajoną', () => {
    const result = filterOpportunities(opportunities, { district: 'antakalnis' });
    expect(result.map((item) => item.id)).toEqual([2]);
  });

  it('ieško pasirinkta kalba, nepaisant raidžių dydžio', () => {
    expect(filterOpportunities(opportunities, { query: 'ŠUNIMIS' }, 'lt')).toHaveLength(1);
    expect(filterOpportunities(opportunities, { query: 'DOGS' }, 'en')).toHaveLength(1);
  });

  it('randa ir rašant be lietuviškų raidžių', () => {
    const found = filterOpportunities(opportunities, { query: 'šunimis' });
    expect(found).toHaveLength(1);
    expect(filterOpportunities(opportunities, { query: 'sunimis' })).toEqual(found);
    expect(filterOpportunities(opportunities, { query: '  SUNIMIS ' })).toEqual(found);
  });

  it('derina sritį ir paiešką', () => {
    const result = filterOpportunities(opportunities, { category: 'animals', query: 'parko' });
    expect(result).toEqual([]);
  });

  it('nekeičia pradinio masyvo', () => {
    const copy = [...opportunities];
    filterOpportunities(opportunities);
    expect(opportunities).toEqual(copy);
  });
});

describe('duomenys', () => {
  it('kiekviena veikla turi žinomą rajoną ir abu vertimus', () => {
    for (const item of opportunities) {
      expect(districts[item.district]).toBeDefined();
      expect(
        item.title.lt && item.title.en && item.description.lt && item.description.en,
      ).toBeTruthy();
    }
  });
});

describe('catalogOptions', () => {
  it('grąžina poras, surikiuotas pagal pavadinimą', () => {
    const options = catalogOptions(districts, 'lt');
    expect(options[0]).toEqual(['antakalnis', 'Antakalnis']);
    expect(options).toHaveLength(Object.keys(districts).length);
  });
});

describe('formatDate', () => {
  it('formatuoja datą pagal kalbą', () => {
    expect(formatDate('2026-12-19', 'lt')).toContain('gruodžio');
    expect(formatDate('2026-12-19', 'en')).toContain('December');
  });
});
