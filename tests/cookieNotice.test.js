import { beforeEach, describe, expect, it } from 'vitest';
import {
  COOKIE_NOTICE_KEY,
  setupCookieNotice,
  shouldShowCookieNotice,
} from '../src/js/cookieNotice.js';

/** Paprasta naršyklės atminties imitacija testams. */
function fakeStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

describe('pranešimas apie slapukus', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('rodomas, kol neuždarytas', () => {
    expect(shouldShowCookieNotice(fakeStorage())).toBe(true);
  });

  it('paspaudus „Supratau“ dingsta ir nebesirodo', () => {
    const storage = fakeStorage();
    const notice = setupCookieNotice(storage);
    expect(document.querySelector('.h-cookies')).toBe(notice);
    expect(notice.querySelector('a').getAttribute('href')).toBe('/privatumas#slapukai');

    notice.querySelector('button').click();
    expect(document.querySelector('.h-cookies')).toBeNull();
    expect(storage.getItem(COOKIE_NOTICE_KEY)).toBe('1');
    expect(setupCookieNotice(storage)).toBeNull();
  });

  it('rodomas, jei atmintis neprieinama', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
    };
    expect(shouldShowCookieNotice(broken)).toBe(true);
  });
});
