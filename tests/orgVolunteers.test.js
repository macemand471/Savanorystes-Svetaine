import { describe, expect, it } from 'vitest';
import {
  filterVolunteers,
  sortVolunteers,
  volunteerSummary,
  volunteersXlsxSheet,
  withTotals,
} from '../src/js/orgVolunteers.js';

const item = (date, state, hours = null) => ({ title: `Veikla ${date}`, date, state, hours });
const volunteer = (key, name, history, grade = 7) => withTotals({ key, name, grade, history });

const ugne = volunteer(1, 'Ugnė Petrauskaitė', [
  item('2026-12-01', 'attended', 2.5),
  item('2026-11-10', 'attended', 2),
  item('2026-10-01', 'missed'),
]);
const jonas = volunteer(2, 'Jonas Žukauskas', [item('2026-12-20', 'upcoming')], 9);
const aiste = volunteer(3, 'Aistė Kazlauskė', [item('2026-12-05', 'waiting')], null);

describe('savanorių CRM', () => {
  it('suskaičiuoja dalyvavimus, neatėjimus ir tik patvirtintas valandas', () => {
    expect(ugne).toMatchObject({ attended: 2, missed: 1, waiting: 0, upcoming: 0, hours: 4.5 });
    expect(ugne.last.date).toBe('2026-12-01');
    expect(jonas).toMatchObject({ attended: 0, upcoming: 1, hours: 0 });
  });

  it('viršaus skaičiai: grįžę bent 2 kartus ir visos valandos', () => {
    expect(volunteerSummary([ugne, jonas, aiste])).toEqual({ total: 3, returning: 1, hours: 4.5 });
  });

  it('filtruoja pagal būseną ir ieško be lietuviškų raidžių', () => {
    const all = [ugne, jonas, aiste];
    expect(filterVolunteers(all, { filter: 'returning' })).toEqual([ugne]);
    expect(filterVolunteers(all, { filter: 'waiting' })).toEqual([aiste]);
    expect(filterVolunteers(all, { filter: 'upcoming' })).toEqual([jonas]);
    expect(filterVolunteers(all, { query: 'zukausk' })).toEqual([jonas]);
    expect(filterVolunteers(all, { query: '  UGNĖ ' })).toEqual([ugne]);
    expect(filterVolunteers(all, { filter: 'nežinomas' })).toHaveLength(3);
  });

  it('rikiuoja pagal paskutinę veiklą, vardą ir valandas', () => {
    const all = [ugne, jonas, aiste];
    expect(sortVolunteers(all, 'recent').map((v) => v.key)).toEqual([2, 3, 1]);
    expect(sortVolunteers(all, 'name').map((v) => v.key)).toEqual([3, 2, 1]);
    expect(sortVolunteers(all, 'hours')[0]).toBe(ugne);
  });

  it('Excel lapas be kontaktų, valandos – skaičius', () => {
    const headers = ['Vardas', 'Klasė', 'D', 'N', 'V', 'Data', 'Veikla'];
    const labels = { title: 'Savanoriai', dateLabel: 'Atsisiųsta', date: '2026-12-23', headers };
    const rows = volunteersXlsxSheet([ugne, aiste], labels).rows.map((row) =>
      row.map((cell) => cell.value),
    );
    expect(rows[3]).toEqual(headers);
    expect(rows[4]).toEqual(['Ugnė Petrauskaitė', 7, 2, 1, 4.5, '2026-12-01', 'Veikla 2026-12-01']);
    expect(rows[5][1]).toBe('');
    expect(JSON.stringify(rows)).not.toContain('@');
  });
});
