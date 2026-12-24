import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRetry } from '../src/js/cityRetry.js';

describe('createRetry', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('bando vis rečiau ir galiausiai sustoja', () => {
    const start = vi.fn();
    const retry = createRetry(start, [100, 500]);
    expect(retry.later()).toBe(true);
    vi.advanceTimersByTime(100);
    expect(start).toHaveBeenCalledTimes(1);
    expect(retry.later()).toBe(true);
    vi.advanceTimersByTime(499);
    expect(start).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(start).toHaveBeenCalledTimes(2);
    expect(retry.later()).toBe(false);
  });

  it('dvi klaidos iš eilės suplanuoja tik vieną bandymą', () => {
    const start = vi.fn();
    const retry = createRetry(start, [100, 500]);
    retry.later();
    retry.later();
    vi.advanceTimersByTime(1000);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('now paleidžia iškart ir atšaukia laukiantį bandymą', () => {
    const start = vi.fn();
    const retry = createRetry(start, [100]);
    retry.later();
    retry.now();
    vi.advanceTimersByTime(1000);
    expect(start).toHaveBeenCalledTimes(1);
  });
});
