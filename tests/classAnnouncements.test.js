import { describe, expect, it } from 'vitest';
import {
  addAnnouncement,
  announcementsFor,
  deleteAnnouncement,
  fetchAnnouncements,
  loadAnnouncements,
  postAnnouncement,
  removeAnnouncement,
  validateAnnouncement,
} from '../src/js/classAnnouncements.js';

// Paprasta atminties „saugykla“ vietoj localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

describe('skelbimai klasei', () => {
  it('kiekviena klasė mato tik savo skelbimus, naujausius viršuje', () => {
    const storage = memoryStorage();
    addAnnouncement(1, ' Senas ', '2026-12-01', storage);
    addAnnouncement(2, 'Kitos klasės', '2026-12-05', storage);
    addAnnouncement(1, 'Naujas', '2026-12-09', storage);
    const texts = announcementsFor(1, loadAnnouncements(storage)).map((a) => a.text);
    expect(texts).toEqual(['Naujas', 'Senas']);
  });

  it('skelbimą galima ištrinti', () => {
    const storage = memoryStorage();
    const { id } = addAnnouncement(1, 'Tekstas', '2026-12-09', storage);
    deleteAnnouncement(id, storage);
    expect(loadAnnouncements(storage)).toEqual([]);
  });

  it('tuščias ar per ilgas skelbimas netinka', () => {
    expect(validateAnnouncement('  ')).toEqual({ text: 'tch.errorAnnouncementEmpty' });
    expect(validateAnnouncement('x'.repeat(501))).toEqual({ text: 'tch.errorAnnouncementLong' });
    expect(validateAnnouncement('Labas')).toEqual({});
  });
});

describe('skelbimai duomenų bazėje', () => {
  const ok = (body) => async () => ({ ok: true, json: async () => body });

  it('grąžina serverio sąrašą arba null, kai migracija nepaleista ar nėra ryšio', async () => {
    const list = [{ id: 1, classId: 2, text: 'Labas', date: '2026-12-12' }];
    expect(await fetchAnnouncements('/api/x', ok({ ok: true, announcements: list }))).toEqual(list);
    const notReady = async () => ({ ok: false, json: async () => ({}) });
    expect(await fetchAnnouncements('/api/x', notReady)).toBeNull();
    const offline = async () => {
      throw new Error('tinklas');
    };
    expect(await fetchAnnouncements('/api/x', offline)).toBeNull();
  });

  it('paskelbia sutvarkytą tekstą ir grąžina serverio klaidas', async () => {
    const sent = [];
    const send = async (path, body) => {
      sent.push(body);
      return { data: { ok: true, announcement: { id: 5, classId: 3, text: body.text } } };
    };
    const result = await postAnnouncement(3, '  Talka  ', send);
    expect(sent).toEqual([{ action: 'create', classId: 3, text: 'Talka' }]);
    expect(result.announcement.id).toBe(5);

    const invalid = async () => ({
      data: { ok: false, errors: { text: 'tch.errorAnnouncementLong' } },
    });
    expect(await postAnnouncement(3, 'x', invalid)).toEqual({
      errors: { text: 'tch.errorAnnouncementLong' },
    });
    const notApproved = async () => ({ data: { ok: false, error: 'sch.notApproved' } });
    expect(await postAnnouncement(3, 'x', notApproved)).toEqual({
      errors: { text: 'sch.notApproved' },
    });
    const broken = async () => ({ data: { ok: false } });
    expect(await postAnnouncement(3, 'x', broken)).toEqual({ errors: { text: 'tch.saveFailed' } });
  });

  it('trynimas grąžina, ar pavyko', async () => {
    expect(await removeAnnouncement(1, async () => ({ data: { ok: true } }))).toBe(true);
    expect(await removeAnnouncement(1, async () => ({ data: { ok: false } }))).toBe(false);
  });
});
