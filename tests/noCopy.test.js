// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { protectFromCopy } from '../src/js/noCopy.js';

describe('protectFromCopy', () => {
  it('neleidžia atidaryti kopijavimo meniu ir tempti žemėlapio', () => {
    const canvas = document.createElement('canvas');
    protectFromCopy(canvas, null);
    expect(canvas.classList.contains('no-copy')).toBe(true);
    for (const name of ['contextmenu', 'dragstart', 'selectstart']) {
      const event = new Event(name, { cancelable: true });
      canvas.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
  });
});
