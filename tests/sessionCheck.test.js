import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logOut } from '../src/js/auth.js';
import { CHECK_INTERVAL_MS, sessionEnded, setupSessionCheck } from '../src/js/sessionCheck.js';
import { SAVED_ACTIVITIES_KEY } from '../src/js/storage.js';

const answer = (body, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  localStorage.clear();
});

describe('atsijungimas', () => {
  beforeEach(() => localStorage.setItem(SAVED_ACTIVITIES_KEY, '[1,2]'));

  it('išvalo pažymėtas veiklas, bet palieka kalbą', async () => {
    localStorage.setItem('voluntis-lang', 'en');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answer({ ok: true, token: 'x' })),
    );
    expect(await logOut()).toBe(true);
    expect(localStorage.getItem(SAVED_ACTIVITIES_KEY)).toBeNull();
    expect(localStorage.getItem('voluntis-lang')).toBe('en');
  });

  it('nepavykus atsijungti pažymėtos veiklos lieka', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answer({ ok: false, token: 'x' })),
    );
    expect(await logOut()).toBe(false);
    expect(localStorage.getItem(SAVED_ACTIVITIES_KEY)).toBe('[1,2]');
  });
});

describe('neveiklumo patikra', () => {
  it('sesija baigėsi tik tada, kai serveris tai pasakė', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    fetch.mockResolvedValueOnce(answer({ ok: true, user: null }));
    expect(await sessionEnded(false)).toBe(true);
    fetch.mockResolvedValueOnce(answer({ ok: true, user: { role: 'student' } }));
    expect(await sessionEnded(false)).toBe(false);
    fetch.mockResolvedValueOnce(answer({ ok: false }, false));
    expect(await sessionEnded(false)).toBe(false);
    fetch.mockRejectedValueOnce(new Error('nėra ryšio'));
    expect(await sessionEnded(false)).toBe(false);
  });

  it('terminą pratęsia tik vartotojo veiksmas', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => answer({ ok: true, user: { role: 'student' } }));
    vi.stubGlobal('fetch', fetch);
    const onEnd = vi.fn();
    setupSessionCheck(onEnd);

    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(fetch.mock.lastCall[0]).toBe('/api/vartotojas.php?tyliai=1');

    document.dispatchEvent(new Event('keydown'));
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(fetch.mock.lastCall[0]).toBe('/api/vartotojas.php');
    expect(onEnd).not.toHaveBeenCalled();

    fetch.mockResolvedValue(answer({ ok: true, user: null }));
    await vi.advanceTimersByTimeAsync(CHECK_INTERVAL_MS);
    expect(fetch.mock.lastCall[0]).toBe('/api/vartotojas.php?tyliai=1');
    expect(onEnd).toHaveBeenCalledOnce();
  });
});
