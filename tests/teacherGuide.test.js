import { describe, expect, it } from 'vitest';
import { t } from '../src/js/i18n.js';
import { GUIDE_STEPS } from '../src/js/messages/teacherGuide.js';

describe('mokytojo aprašymas „Kaip tai veikia“', () => {
  it('kiekviena kortelė turi pavadinimą ir tekstą abiem kalbomis', () => {
    for (const [name, count] of Object.entries(GUIDE_STEPS)) {
      for (let i = 1; i <= count; i++) {
        for (const lang of ['lt', 'en']) {
          for (const part of ['title', 'text']) {
            const key = `guide.${name}${i}.${part}`;
            expect(t(key, lang), key).not.toBe(key);
          }
        }
      }
    }
  });
});
