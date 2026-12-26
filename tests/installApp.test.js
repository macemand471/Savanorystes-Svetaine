import { existsSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messages, setLang } from '../src/js/i18n.js';
import { buildInstall, isInstalledWindow, manualHintKey } from '../src/js/installApp.js';

const lt = messages.lt;

/** Apsimeta Chrome naršykle, kuri leidžia įdiegti svetainę. */
function offerInstall() {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  event.prompt = vi.fn(async () => ({ outcome: 'accepted' }));
  globalThis.dispatchEvent(event);
  return event;
}

function build() {
  const section = buildInstall(document.createElement('svg'));
  return { section, button: section.querySelector('button'), text: section.querySelector('p') };
}

describe('mygtukas „Parsisiųsti Voluntis“', () => {
  beforeEach(() => setLang('lt'));

  it('atidaro naršyklės įdiegimo langą, bet tą patį leidimą naudoja tik kartą', () => {
    const event = offerInstall();
    const { button, text } = build();
    button.click();
    expect(event.defaultPrevented).toBe(true);
    expect(event.prompt).toHaveBeenCalledTimes(1);
    button.click();
    expect(event.prompt).toHaveBeenCalledTimes(1);
    expect(text.textContent).toBe(lt['install.hint.other']);
  });

  it('įdiegus parašo, kur ieškoti ikonos', () => {
    const { text } = build();
    globalThis.dispatchEvent(new Event('appinstalled'));
    expect(text.textContent).toBe(lt['install.done']);
  });

  it('paaiškinimas priklauso nuo naršyklės', () => {
    expect(manualHintKey({ navigator: { userAgent: 'iPhone' } })).toBe('install.hint.ios');
    expect(manualHintKey({ navigator: { platform: 'MacIntel', maxTouchPoints: 5 } })).toBe(
      'install.hint.ios',
    );
    expect(manualHintKey({ navigator: {}, onbeforeinstallprompt: null })).toBe('install.hint.menu');
    expect(manualHintKey({ navigator: { userAgent: 'Firefox' } })).toBe('install.hint.other');
  });

  it('atidarius iš ikonos mygtuko nereikia', () => {
    expect(isInstalledWindow({ matchMedia: () => ({ matches: true }) })).toBe(true);
    expect(isInstalledWindow({ matchMedia: () => ({ matches: false }), navigator: {} })).toBe(
      false,
    );
  });
});

describe('manifest.webmanifest', () => {
  it('visos nurodytos ikonos yra', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
    for (const { src } of manifest.icons) expect(existsSync(`public${src}`)).toBe(true);
  });
});
