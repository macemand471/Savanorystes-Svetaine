// „Pranešk man“ forma ir laiškų nuorodos.
import { describe, expect, it } from 'vitest';
import { notifyResultKey, validateNotify } from '../src/js/notify.js';
import { readNotificationLink } from '../src/js/notifications.js';

describe('validateNotify', () => {
  it('reikia teisingo el. pašto ir pažymėto amžiaus', () => {
    expect(validateNotify({ email: 'ne-pastas', ageOk: false })).toEqual({
      email: 'form.errorEmail',
      ageOk: 'acts.errorAge',
    });
    expect(validateNotify({ email: 'ona@pvz.lt', ageOk: true })).toEqual({});
  });
});

describe('notifyResultKey', () => {
  it('sėkmę rodo tik tada, kai serveris išsaugojo', () => {
    expect(notifyResultKey({ status: 200, data: { ok: true } })).toBe('acts.notifyDone');
    expect(notifyResultKey({ status: 429, data: { ok: false } })).toBe('acts.notifyTooMany');
    expect(notifyResultKey({ status: 503, data: {} })).toBe('acts.notifyFailed');
  });
});

describe('readNotificationLink', () => {
  const token = 'a1'.repeat(32);
  it('atskiria patvirtinimą ir atsisakymą', () => {
    expect(readNotificationLink(`?patvirtinti=${token}`)).toEqual({ action: 'confirm', token });
    expect(readNotificationLink(`?atsisakyti=${token}`)).toEqual({ action: 'unsubscribe', token });
  });
  it('netinkama nuoroda – null', () => {
    expect(readNotificationLink('')).toBeNull();
    expect(readNotificationLink('?patvirtinti=<script>')).toBeNull();
  });
});
