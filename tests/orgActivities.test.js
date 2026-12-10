import { describe, expect, it } from 'vitest';
import {
  activityPayload,
  orgListStatus,
  orgSummary,
  sortOrgActivities,
} from '../src/js/orgActivities.js';
import { toOpportunity } from '../src/js/publicActivities.js';
import { categories, districts } from '../src/data/catalog.js';
import { readFileSync } from 'node:fs';

const values = {
  title: ' Medžių sodinimas ',
  category: 'environment',
  district: 'verkiai',
  address: ' Parko g. 1 ',
  date: '2027-04-10',
  time: '10:00',
  spots: '12',
  hours: '2,5',
  description: ' Sodinsime medžius parke kartu su mokiniais. ',
};

const activity = (id, status, date, extra = {}) => ({
  id,
  title: `Veikla ${id}`,
  status,
  date,
  time: '10:00',
  registered: 0,
  cancelled: false,
  ...extra,
});

describe('organizacijos veiklos', () => {
  it('formos reikšmės paverčiamos serveriui: be tarpų, skaičiai kaip skaičiai', () => {
    expect(activityPayload(values)).toMatchObject({
      title: 'Medžių sodinimas',
      address: 'Parko g. 1',
      spots: 12,
      hours: 2.5,
      description: 'Sodinsime medžius parke kartu su mokiniais.',
    });
  });

  it('juodraščiai ir artėjančios viršuje, įvykusios ir atšauktos apačioje', () => {
    const list = [
      activity(1, 'past', '2026-11-01'),
      activity(2, 'upcoming', '2027-02-01', { cancelled: true }),
      activity(3, 'upcoming', '2027-01-15'),
      activity(4, 'draft', '2027-01-10'),
    ];
    expect(sortOrgActivities(list).map((a) => a.id)).toEqual([4, 3, 1, 2]);
    expect(orgListStatus(list[1])).toBe('cancelled');
  });

  it('aktyvios – tik paskelbtos, neatšauktos ir dar neįvykusios', () => {
    const list = [
      activity(1, 'upcoming', '2027-01-15', { registered: 3 }),
      activity(2, 'upcoming', '2027-02-01', { cancelled: true, registered: 5 }),
      activity(3, 'draft', '2027-01-10'),
      activity(4, 'past', '2026-11-01', { registered: 2 }),
    ];
    expect(orgSummary(list)).toEqual({ active: 1, students: 3 });
    expect(orgSummary([])).toEqual({ active: 0, students: 0 });
  });
});

describe('viešos veiklos', () => {
  it('serverio veikla tinka bilietams: tekstas abiem kalbom, organizacija patikrinta', () => {
    const item = toOpportunity({ id: 1, title: 'Šunų vedžiojimas', description: 'Aprašymas' });
    expect(item.title).toEqual({ lt: 'Šunų vedžiojimas', en: 'Šunų vedžiojimas' });
    expect(item.description.en).toBe('Aprašymas');
    expect(item.verified).toBe(true);
  });

  it('PHP patikrinimas žino tas pačias sritis ir rajonus kaip svetainė', () => {
    const php = readFileSync('public/api/_lib/activity.php', 'utf8');
    for (const key of [...Object.keys(categories), ...Object.keys(districts)]) {
      expect(php).toContain(`'${key}'`);
    }
  });
});
