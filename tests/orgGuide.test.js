// Viešo puslapio „Organizacijoms“ instrukcija: kiekviena kortelė turi tekstus abiem kalbomis.
import { describe, expect, it } from 'vitest';
import { t } from '../src/js/i18n.js';

// Turi sutapti su ORG_GUIDE_PHASES faile src/js/organizations.js (3 + 4 + 3 žingsniai).
const STEPS = 10;
const PHASES = 3;

describe('puslapio „Organizacijoms“ instrukcija', () => {
  it('kiekvienas žingsnis ir etapas turi tekstus abiem kalbomis', () => {
    const keys = [];
    for (let i = 1; i <= STEPS; i++) keys.push(`orgs.guide${i}.title`, `orgs.guide${i}.text`);
    for (let i = 1; i <= PHASES; i++) keys.push(`orgs.phase${i}.title`, `orgs.phase${i}.text`);
    for (const key of keys) {
      for (const lang of ['lt', 'en']) expect(t(key, lang), key).not.toBe(key);
    }
  });
});
