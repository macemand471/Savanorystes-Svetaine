import { describe, expect, it } from 'vitest';
import {
  checkCode,
  codeFromUrl,
  joinClass,
  normalizeCode,
  upcomingClassActivities,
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
    expect(await joinClass('K7B4QX', ok)).toEqual({ klass: { id: 3, name: '7b' } });
    const notFound = async () => ({ data: { ok: false, errors: { code: 'join.error.notFound' } } });
    expect((await joinClass('ZZZZZZ', notFound)).error).toBe('join.error.notFound');
    const broken = async () => {
      throw new Error('tinklas');
    };
    expect((await joinClass('ZZZZZZ', broken)).error).toBe('join.error.failed');
  });

  it('rodo tik būsimas tos klasės veiklas, artimiausias pirmas', () => {
    const activities = [
      { id: 1, title: 'Praėjusi', date: '2026-12-01', classIds: [1] },
      { id: 2, title: 'Vėlesnė', date: '2027-02-10', classIds: [1, 2] },
      { id: 3, title: 'Kitai klasei', date: '2027-01-05', classIds: [2] },
      { id: 4, title: 'Artimiausia', date: '2026-12-15', classIds: [1] },
    ];
    const titles = upcomingClassActivities(1, activities, '2026-12-09').map((a) => a.title);
    expect(titles).toEqual(['Artimiausia', 'Vėlesnė']);
  });
});
