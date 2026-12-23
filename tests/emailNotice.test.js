import { expect, it } from 'vitest';
import { needsEmailNotice, showEmailNotice } from '../src/js/emailNotice.js';

it('prašymą patvirtinti el. paštą rodo tik tada, kai serveris sako „nepatvirtintas“', () => {
  expect(needsEmailNotice({ emailVerified: false })).toBe(true);
  expect(needsEmailNotice({ emailVerified: true })).toBe(false);
  expect(needsEmailNotice({ emailVerified: null })).toBe(false); // nepaleista migracija 021
  expect(needsEmailNotice(null)).toBe(false);

  document.body.innerHTML = '<main><h1>Erdvė</h1></main>';
  showEmailNotice({ emailVerified: true });
  expect(document.querySelector('.p-email-notice')).toBeNull();
  showEmailNotice({ emailVerified: false });
  expect(document.querySelector('main').firstElementChild.querySelector('button')).not.toBeNull();
});
