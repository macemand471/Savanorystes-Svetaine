import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCodeStep } from '../src/js/loginCode.js';
import { t } from '../src/js/i18n.js';
import { validateLoginCode } from '../src/js/validate.js';

describe('validateLoginCode', () => {
  it('tik 6 skaitmenys, tarpai nesvarbūs', () => {
    expect(validateLoginCode({ code: '012345' })).toEqual({});
    expect(validateLoginCode({ code: ' 012 345 ' })).toEqual({});
    for (const code of ['', '12345', '1234567', '12a456']) {
      expect(validateLoginCode({ code })).toEqual({ code: 'login.errorCode' });
    }
  });
});

describe('administratoriaus kodo žingsnis', () => {
  let form;
  let answer; // ką atsako /api/prisijungti-kodas.php
  const resend = vi.fn();
  const onLoggedIn = vi.fn();
  const onBack = vi.fn();
  const text = (selector) => form.querySelector(selector).textContent;

  function submit(code) {
    form.elements.code.value = code;
    form.dispatchEvent(new Event('submit', { cancelable: true }));
  }

  beforeEach(() => {
    vi.clearAllMocks();
    document.body.innerHTML = `
      <form hidden>
        <input name="code" /><span data-error="code"></span>
        <button type="submit"></button>
        <p data-form-failed></p><p data-code-sent></p>
        <button type="button" data-code-resend></button>
        <button type="button" data-code-back></button>
      </form>`;
    form = document.querySelector('form');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path) => ({
        ok: true,
        status: 200,
        json: async () => (path === '/api/csrf.php' ? { token: 'x' } : answer),
      })),
    );
    createCodeStep({ form, resend, onLoggedIn, onBack }).open();
  });

  it('netinkamo kodo serveriui nesiunčia', () => {
    submit('123');
    expect(text('[data-error=code]')).toBe(t('login.errorCode', 'lt'));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('teisingas kodas prijungia, neteisingas rodo klaidą', async () => {
    answer = { ok: false, error: 'login.errorCodeWrong' };
    submit('111111');
    await vi.waitFor(() =>
      expect(text('[data-form-failed]')).toBe(t('login.errorCodeWrong', 'lt')),
    );
    expect(onLoggedIn).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(form.querySelector('button[type=submit]').disabled).toBe(false));

    answer = { ok: true, user: { role: 'admin' } };
    submit('222222');
    await vi.waitFor(() => expect(onLoggedIn).toHaveBeenCalledWith({ role: 'admin' }));
  });

  it('„Siųsti naują kodą“ praneša, ar pavyko', async () => {
    const button = form.querySelector('[data-code-resend]');
    resend.mockResolvedValueOnce({ status: 200, data: { ok: true, codeRequired: true } });
    button.click();
    await vi.waitFor(() => expect(text('[data-code-sent]')).toBe(t('login.codeResent', 'lt')));

    resend.mockResolvedValueOnce({
      status: 503,
      data: { ok: false, error: 'login.errorCodeMail' },
    });
    button.click();
    await vi.waitFor(() => expect(text('[data-form-failed]')).toBe(t('login.errorCodeMail', 'lt')));
    expect(text('[data-code-sent]')).toBe('');
  });

  it('„Grįžti“ paslepia kodo formą', () => {
    form.querySelector('[data-code-back]').click();
    expect(form.hidden).toBe(true);
    expect(onBack).toHaveBeenCalled();
  });
});
