import { describe, expect, it } from 'vitest';
import { countText, messages } from '../src/js/i18n.js';
import { readCategoryParam, readSearchParams, searchUrl } from '../src/js/filter.js';
import { validateContact } from '../src/js/contact.js';
import { categories, districts } from '../src/data/catalog.js';
import { districtShapes } from '../src/data/vilniusMap.js';

describe('žemėlapis', () => {
  it('turi visas 21 seniūniją, ir kiekviena yra kataloge', () => {
    expect(Object.keys(districts)).toHaveLength(21);
    expect(districtShapes.map((s) => s.id).sort()).toEqual(Object.keys(districts).sort());
  });
});

describe('countText', () => {
  it('naudoja teisingas lietuviškas formas', () => {
    expect(countText(1, 'home.count', 'lt')).toBe('1 veikla');
    expect(countText(3, 'home.count', 'lt')).toBe('3 veiklos');
    expect(countText(0, 'home.count', 'lt')).toBe('0 veiklų');
    expect(countText(12, 'home.count', 'lt')).toBe('12 veiklų');
    expect(countText(21, 'home.count', 'lt')).toBe('21 veikla');
  });

  it('veikia angliškai', () => {
    expect(countText(1, 'home.count', 'en')).toBe('1 activity');
    expect(countText(3, 'home.count', 'en')).toBe('3 activities');
  });
});

describe('paieškos nuoroda', () => {
  it('be laukų veda į visas veiklas', () => {
    expect(searchUrl({ query: '   ', district: '' })).toBe('veiklos');
  });

  it('užkoduoja paiešką ir rajoną', () => {
    const url = searchUrl({ query: ' šunys ', district: 'antakalnis' });
    expect(url.startsWith('veiklos?')).toBe(true);
    expect(readSearchParams(url.split('?')[1], districts)).toEqual({
      query: 'šunys',
      district: 'antakalnis',
    });
  });

  it('nežinomą rajoną ignoruoja', () => {
    expect(readSearchParams('?district=marsas', districts).district).toBe('');
    expect(readSearchParams('?district=toString', districts).district).toBe('');
  });
});

describe('validateContact', () => {
  const good = { email: 'ona@gmail.com', message: 'Kiek valandų reikia aštuntokui?' };

  it('teisingai užpildyta forma neturi klaidų', () => {
    expect(validateContact(good)).toEqual({});
  });

  it('randa tuščius ir neteisingus laukus', () => {
    expect(validateContact({ email: 'ona@', message: 'trumpa' })).toEqual({
      email: 'contact.errorEmail',
      message: 'contact.errorMessage',
    });
  });

  it('klaidų raktai turi vertimus abiem kalbomis', () => {
    for (const key of Object.values(validateContact({}))) {
      expect(messages.lt[key]).toBeTruthy();
      expect(messages.en[key]).toBeTruthy();
    }
  });
});

describe('sritis adrese (nuorodos iš puslapio „Mokiniams“)', () => {
  it('perskaito žinomą sritį ir praleidžia nežinomą', () => {
    expect(readCategoryParam('?category=animals', categories)).toEqual(['animals']);
    expect(readCategoryParam('?category=marsas', categories)).toEqual([]);
    expect(readCategoryParam('?category=toString', categories)).toEqual([]);
    expect(readCategoryParam('', categories)).toEqual([]);
  });
});
