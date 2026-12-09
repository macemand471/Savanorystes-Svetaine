import { describe, expect, it } from 'vitest';
import {
  addOrgActivity,
  deleteOrgDraft,
  loadOrgActivities,
  orgListStatus,
  orgSummary,
  publishOrgActivity,
  setOrgActivityCancelled,
  updateOrgActivity,
} from '../src/js/orgActivities.js';

// Paprasta atminties „saugykla“ vietoj localStorage.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

const values = {
  title: ' Medžių sodinimas ',
  category: 'environment',
  district: 'verkiai',
  address: 'Parko g. 1',
  date: '2027-04-10',
  time: '10:00',
  spots: '12',
  hours: '2,5',
  description: 'Sodinsime medžius parke kartu su mokiniais.',
};

describe('organizacijos veiklos', () => {
  it('pradžioje rodomos pavyzdinės veiklos, nauja išsaugoma', () => {
    const storage = memoryStorage();
    const count = loadOrgActivities(storage).length;
    const created = addOrgActivity(values, false, storage);
    expect(created).toMatchObject({ title: 'Medžių sodinimas', hours: 2.5, status: 'upcoming' });
    expect(loadOrgActivities(storage)).toHaveLength(count + 1);
  });

  it('juodraštį galima redaguoti ir paskelbti', () => {
    const storage = memoryStorage();
    const { id } = addOrgActivity(values, true, storage);
    updateOrgActivity(id, { ...values, title: 'Kitas pavadinimas' }, false, storage);
    let saved = loadOrgActivities(storage).find((a) => a.id === id);
    expect(saved).toMatchObject({ title: 'Kitas pavadinimas', status: 'draft' });
    publishOrgActivity(id, storage);
    saved = loadOrgActivities(storage).find((a) => a.id === id);
    expect(saved.status).toBe('upcoming');
  });

  it('atšaukta veikla nebeskaičiuojama aktyvia, ją galima atkurti', () => {
    const storage = memoryStorage();
    const { id } = addOrgActivity(values, false, storage);
    const before = orgSummary(loadOrgActivities(storage)).active;
    setOrgActivityCancelled(id, true, storage);
    const list = loadOrgActivities(storage);
    expect(orgListStatus(list.find((a) => a.id === id))).toBe('cancelled');
    expect(orgSummary(list).active).toBe(before - 1);
    setOrgActivityCancelled(id, false, storage);
    expect(orgSummary(loadOrgActivities(storage)).active).toBe(before);
  });

  it('ištrinti galima tik juodraštį', () => {
    const storage = memoryStorage();
    const draft = addOrgActivity(values, true, storage);
    const published = addOrgActivity(values, false, storage);
    expect(deleteOrgDraft(published.id, storage)).toBe(false);
    expect(deleteOrgDraft(draft.id, storage)).toBe(true);
    expect(loadOrgActivities(storage).some((a) => a.id === draft.id)).toBe(false);
  });
});
