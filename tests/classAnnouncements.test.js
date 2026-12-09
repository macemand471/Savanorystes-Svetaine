import { describe, expect, it } from 'vitest';
import {
  addAnnouncement,
  announcementsFor,
  deleteAnnouncement,
  loadAnnouncements,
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
