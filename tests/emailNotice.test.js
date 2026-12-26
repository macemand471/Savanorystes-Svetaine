import { expect, it } from 'vitest';
import {
  needsEmailNotice,
  showEmailBlock,
  showEmailNotice,
  verifyKey,
} from '../src/js/emailNotice.js';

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

it('mokiniui rašo „tu“, kitiems – „jūs“', () => {
  expect(verifyKey('verify.sent', { role: 'student' })).toBe('verify.sent.student');
  expect(verifyKey('verify.sent', { role: 'teacher' })).toBe('verify.sent');
  expect(verifyKey('verify.login', null)).toBe('verify.login');
  expect(verifyKey('verify.loading', { role: 'student' })).toBe('verify.loading');
});

it('naujam mokiniui vietoj erdvės rodo tik prašymą, o tikrasis turinys lieka paslėptas', () => {
  document.body.innerHTML = '<main id="turinys" hidden><p data-class-title></p></main>';
  showEmailBlock({ role: 'student', emailBlocked: true });
  const [area, block] = document.querySelectorAll('main');
  expect(area.hidden).toBe(true);
  expect(area.querySelector('[data-class-title]')).not.toBeNull(); // puslapio skriptai jo dar ieško
  expect(document.getElementById('turinys')).toBe(block);
  expect(block.querySelectorAll('button')).toHaveLength(2);
});
