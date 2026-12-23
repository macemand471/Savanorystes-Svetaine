import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLang, setLang } from '../src/js/i18n.js';
import { browserStorage } from '../src/js/storage.js';

describe('naršyklės atmintis', () => {
  afterEach(() => vi.restoreAllMocks());

  it('naudoja localStorage, kai ji prieinama', () => {
    expect(browserStorage()).toBe(globalThis.localStorage);
  });

  it('užblokavus localStorage puslapis veikia ir kalbą įsimena laikinai', () => {
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(getLang()).toBe('lt');
    setLang('en');
    expect(getLang()).toBe('en');
  });
});
