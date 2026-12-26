import { describe, expect, it } from 'vitest';
import {
  activityProgress,
  applyDecision,
  decisionTime,
  hoursSummary,
  sortHoursActivities,
} from '../src/js/orgHours.js';
import { previewItem } from '../src/js/orgActivities.js';

const person = (id, status, hours = null) => ({ id, name: `Mokinys ${id}`, status, hours });
const activity = (id, date, participants, hours = 2.5) => ({
  id,
  title: `Veikla ${id}`,
  date,
  time: '10:00',
  hours,
  participants,
});

describe('valandų tvirtinimas', () => {
  it('suskaičiuoja, kiek dalyvių patvirtinta, atmesta ir laukia', () => {
    const item = activity(1, '2026-12-01', [
      person(1, 'confirmed', 2.5),
      person(2, 'rejected'),
      person(3, 'registered'),
      person(4, 'registered'),
    ]);
    expect(activityProgress(item)).toEqual({ total: 4, confirmed: 1, rejected: 1, waiting: 2 });
  });

  it('viršaus skaičiai: laukia, patvirtintos valandos (su puse), įvykusios veiklos', () => {
    const items = [
      activity(1, '2026-12-01', [person(1, 'confirmed', 2.5), person(2, 'registered')]),
      activity(2, '2026-12-02', [person(3, 'confirmed', 3)]),
      activity(3, '2026-12-03', []),
    ];
    expect(hoursSummary(items)).toEqual({ waiting: 1, hours: 5.5, activities: 3 });
  });

  it('veiklos, kuriose kas nors laukia, viršuje; toliau naujausios', () => {
    const items = [
      activity(1, '2026-12-08', [person(1, 'confirmed', 2)]),
      activity(2, '2026-11-20', [person(2, 'registered')]),
      activity(3, '2026-12-09', []),
    ];
    expect(sortHoursActivities(items).map((a) => a.id)).toEqual([2, 3, 1]);
  });

  it('patvirtinus valandos paimamos iš veiklos, atmetus ar atšaukus – išvalomos', () => {
    let items = [activity(1, '2026-12-01', [person(7, 'registered')], 3)];
    const decision = { at: '2026-12-02T10:00:00Z', by: 'Vida Valandaitė' };
    items = applyDecision(items, 7, 'confirmed', decision);
    expect(items[0].participants[0]).toMatchObject({ status: 'confirmed', hours: 3, decision });
    items = applyDecision(items, 7, 'registered');
    expect(items[0].participants[0]).toMatchObject({
      status: 'registered',
      hours: null,
      decision: null,
    });
  });

  it('sprendimo laikas – datos ir laiko tekstas vartotojo laiku', () => {
    const local = new Date(2026, 11, 23, 9, 5); // 9:05 to kompiuterio laiku, kuriame leidžiamas testas
    expect(decisionTime(local.toISOString())).toEqual({ date: '2026-12-23', time: '09:05' });
  });
});

describe('naujos veiklos peržiūra', () => {
  it('tuščiuose laukuose rodo pavyzdinį tekstą', () => {
    const item = previewItem({}, 'lt', '', false, '2026-12-10');
    expect(item.title.lt).toBe('Jūsų veiklos pavadinimas');
    expect(item.organization).toBe('Jūsų organizacija');
    expect(item.date).toBe('2026-12-10');
    expect(item.hours).toBe('?');
    expect(item.spots).toBe(10); // ne 0, kad bilietas nerodytų „Vietų nebėra“
  });

  it('užpildyti laukai patenka į bilietą (valandos su kableliu)', () => {
    const item = previewItem(
      { title: ' Šunų vedžiojimas ', category: 'animals', hours: '1,5', spots: '8' },
      'lt',
      'Gyvūnų namai',
      true,
    );
    expect(item).toMatchObject({
      category: 'animals',
      organization: 'Gyvūnų namai',
      verified: true,
      hours: 1.5,
      spots: 8,
    });
    expect(item.title.lt).toBe('Šunų vedžiojimas');
  });
});

describe('veiklos išsaugojimo klaidos', () => {
  it('kiekvienai serverio klaidai – savas paaiškinimas', async () => {
    const { saveErrorKey } = await import('../src/js/orgActivities.js');
    expect(saveErrorKey(403)).toBe('nv.errorRole');
    expect(saveErrorKey(401)).toBe('nv.errorLogin');
    expect(saveErrorKey(409)).toBe('org.needsMigration');
    expect(saveErrorKey(500)).toBe('org.saveFailed');
  });
});
