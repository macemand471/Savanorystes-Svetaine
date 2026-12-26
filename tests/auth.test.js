import { describe, expect, it, vi } from 'vitest';
import {
  afterRegisterPath,
  askToLogin,
  classCodeFromNext,
  registerHref,
  safeNextPath,
  studentActivityPath,
} from '../src/js/auth.js';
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
    // Naršyklė tabuliaciją ir naują eilutę adrese praleidžia, todėl tai – „//blogas.lt“.
    expect(safeNextPath('/\t/blogas.lt')).toBe('/');
    expect(safeNextPath('/\n/blogas.lt')).toBe('/');
    expect(safeNextPath('/mokinys?kodas=K7B4QX#klase')).toBe('/mokinys?kodas=K7B4QX#klase');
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

describe('grįžimas į veiklą', () => {
  it('svečias po registracijos grįžta prie pasirinktos veiklos', () => {
    const path = studentActivityPath(5);
    expect(registerHref(path)).toBe(
      '/registracija?role=student&next=%2Fmokinys%2Fveiklos%3Fveikla%3D5',
    );
    expect(afterRegisterPath('student', path)).toBe(path);
  });

  it('pasibaigus prisijungimui prašo prisijungti ir grąžina atgal, kitų klaidų neliečia', () => {
    const open = vi.fn();
    expect(askToLogin({ ok: false, error: 'signup.full' }, '/mokinys', open)).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(askToLogin({ ok: false, error: 'login' }, studentActivityPath(5), open)).toBe(true);
    expect(open).toHaveBeenCalledWith('/prisijungti?next=%2Fmokinys%2Fveiklos%3Fveikla%3D5');
  });
});

describe('klasės kodas per prisijungimą ir registraciją (QR)', () => {
  it('kodą randa tik mokinio erdvės nuorodoje', () => {
    expect(classCodeFromNext('/mokinys?kodas=k7b4qx')).toBe('K7B4QX');
    expect(classCodeFromNext('/mokinys/?kodas=K7B4QX')).toBe('K7B4QX');
    expect(classCodeFromNext('/mokytojas?kodas=K7B4QX')).toBe('');
    expect(classCodeFromNext('https://blogas.lt/mokinys?kodas=K7B4QX')).toBe('');
    expect(classCodeFromNext(null)).toBe('');
  });

  it('„Registruokis“ perduoda kodą ir pažymi mokinio rolę', () => {
    expect(registerHref('/mokinys?kodas=K7B4QX')).toBe(
      '/registracija?role=student&next=%2Fmokinys%3Fkodas%3DK7B4QX',
    );
    expect(registerHref('/mokytojas')).toBe('/registracija');
    expect(registerHref('/mokinysx')).toBe('/registracija');
    expect(registerHref(null)).toBe('/registracija');
  });

  it('po registracijos grįžta į next tik savo rolės erdvėje', () => {
    expect(afterRegisterPath('student', '/mokinys?kodas=K7B4QX')).toBe('/mokinys?kodas=K7B4QX');
    expect(afterRegisterPath('teacher', '/mokinys?kodas=K7B4QX')).toBe('/mokytojas');
    expect(afterRegisterPath('student', '/mokinysx')).toBe('/mokinys');
    expect(afterRegisterPath('student', '//blogas.lt')).toBe('/mokinys');
    expect(afterRegisterPath('student', null)).toBe('/mokinys');
  });
});
