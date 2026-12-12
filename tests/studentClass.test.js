import { describe, expect, it } from 'vitest';
import {
  checkCode,
  codeFromUrl,
  joinClass,
  normalizeCode,
  changeSchoolSignup,
  fetchClassActivities,
} from '../src/js/studentClass.js';

describe('mokinio prisijungimas prie klasės', () => {
  it('kodą sutvarko: didžiosios raidės, be tarpų ir brūkšnelių', () => {
    expect(normalizeCode(' k7b 4q-x ')).toBe('K7B4QX');
  });

  it('priima teisingą kodą, net jei įvestas mažosiomis raidėmis', () => {
    expect(checkCode('m8a2rt')).toEqual({ code: 'M8A2RT' });
  });

  it('praneša apie tuščią ir netinkamą kodą', () => {
    expect(checkCode('  ').error).toBe('join.error.empty');
    expect(checkCode('K7B4').error).toBe('join.error.format');
    expect(checkCode('K7B4Q0').error).toBe('join.error.format'); // 0 kode nebūna
  });

  it('kodą paima iš QR nuorodos', () => {
    expect(codeFromUrl('?kodas=k7b4qx')).toBe('K7B4QX');
    expect(codeFromUrl('?kitas=1')).toBe('');
  });

  it('prisijungia per serverį arba grąžina serverio klaidą', async () => {
    const ok = async () => ({ data: { ok: true, class: { id: 3, name: '7b' } } });
    expect(await joinClass('K7B4QX', ok)).toEqual({ klass: { id: 3, name: '7b' }, request: null });
    const notFound = async () => ({ data: { ok: false, errors: { code: 'join.error.notFound' } } });
    expect((await joinClass('ZZZZZZ', notFound)).error).toBe('join.error.notFound');
    const broken = async () => {
      throw new Error('tinklas');
    };
    expect((await joinClass('ZZZZZZ', broken)).error).toBe('join.error.failed');
  });

  it('kai mokytojas dar nepriėmė, grąžina prašymą, o ne klasę', async () => {
    const reply = async () => ({
      data: { ok: true, class: null, request: { id: 4, name: '8a', teacher: 'R. P.' } },
    });
    expect(await joinClass('M8A2RT', reply)).toEqual({
      klass: null,
      request: { id: 4, name: '8a', teacher: 'R. P.' },
    });
  });

  it('užsirašymas į mokyklos veiklą: žinomos klaidos perduodamos, kitos – bendra', async () => {
    const reply = (data) => async () => ({ status: 200, data });
    expect(await changeSchoolSignup(5, 'register', reply({ ok: true, spotsLeft: 2 }))).toEqual({
      ok: true,
      spotsLeft: 2,
    });
    expect((await changeSchoolSignup(5, 'register', reply({ error: 'signup.full' }))).error).toBe(
      'signup.full',
    );
    expect((await changeSchoolSignup(5, 'register', reply({ error: 'kita' }))).error).toBe(
      'signup.failed',
    );
  });

  it('klasės veiklos: nepavykus gauti – tuščias sąrašas', async () => {
    const broken = async () => ({ ok: false });
    expect(await fetchClassActivities(broken)).toEqual([]);
  });
});
