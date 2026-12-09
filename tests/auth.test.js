import { describe, expect, it } from 'vitest';
import { safeNextPath } from '../src/js/auth.js';
import { setupPage, showAccount } from '../src/js/layout.js';
import { validateLogin, validateNewPassword } from '../src/js/validate.js';

describe('validateLogin', () => {
  it('teisingi duomenys be klaidų', () => {
    expect(validateLogin({ email: 'ona@pvz.lt', password: 'x' })).toEqual({});
  });

  it('tušti laukai ir blogas el. paštas', () => {
    expect(validateLogin({ email: 'ne-pastas', password: '' })).toEqual({
      email: 'form.errorEmail',
      password: 'login.errorPassword',
    });
  });
});

describe('validateNewPassword', () => {
  it('bent 8 simboliai ir ne daugiau 72 baitų', () => {
    expect(validateNewPassword({ password: 'trumpas' })).toEqual({
      password: 'register.errorPassword',
    });
    expect(validateNewPassword({ password: 'pakankamas' })).toEqual({});
    expect(validateNewPassword({ password: 'ž'.repeat(40) }).password).toBeTruthy();
  });
});

describe('safeNextPath', () => {
  it('leidžia tik savo svetainės kelius', () => {
    expect(safeNextPath('/mokytojams')).toBe('/mokytojams');
    expect(safeNextPath(null)).toBe('/');
    expect(safeNextPath('https://blogas.lt')).toBe('/');
    expect(safeNextPath('//blogas.lt')).toBe('/');
    expect(safeNextPath('/\\blogas.lt')).toBe('/');
  });
});

describe('viršaus paskyros mygtukai', () => {
  it('neprisijungus rodo „Prisijungti“ ir „Registruotis“, prisijungus – vardą ir „Atsijungti“', () => {
    document.body.innerHTML = '<header data-site-header></header>';
    setupPage({ page: 'prisijungti', render: () => {} });
    const header = document.querySelector('header');
    const visible = () =>
      [...header.querySelectorAll('.h-header-cta')]
        .filter((n) => !n.hidden)
        .map((n) => n.className);

    expect(header.querySelector('.h-header-cta[href="/prisijungti"]').hidden).toBe(false);
    expect(header.querySelector('[data-logout]').hidden).toBe(true);
    expect(visible()).toHaveLength(2);

    showAccount(header, { firstName: 'Ona', lastName: 'Mokytoja', role: 'teacher' });
    expect(header.querySelector('.h-header-cta[href="/prisijungti"]').hidden).toBe(true);
    expect(header.querySelector('.h-header-user').textContent).toContain('Ona');
    expect(header.querySelector('.h-header-cta[data-logout]').hidden).toBe(false);
    // Telefono meniu taip pat pasikeičia
    expect(header.querySelector('.h-nav-mobile[href="/prisijungti"]').hidden).toBe(true);
    expect(header.querySelector('.h-nav-mobile[data-logout]').hidden).toBe(false);
  });
});
