import { describe, expect, it } from 'vitest';
import {
  activityStatus,
  audienceText,
  fetchSchoolActivities,
  listStatus,
  saveSchoolActivity,
  setSchoolActivityCancelled,
  sortActivities,
  whenText,
} from '../src/js/schoolActivities.js';

// Netikras serveris: grąžina nurodytą atsakymą ir įsimena, kas buvo išsiųsta.
function fakePost(data) {
  const calls = [];
  const post = async (path, body) => {
    calls.push({ path, body });
    return { status: 200, data };
  };
  return { post, calls };
}

const jsonResponse = (status, data) => async () => ({ ok: status === 200, json: async () => data });

describe('mokyklos veiklos', () => {
  it('veiklos gaunamos iš serverio', async () => {
    const result = await fetchSchoolActivities(jsonResponse(200, { ok: true, activities: [] }));
    expect(result).toEqual({ ready: true, activities: [], teacherActivities: [] });
  });

  it('mokykla gauna ir savo mokytojų veiklas (tik peržiūrai)', async () => {
    const teacherActivities = [{ id: 3, title: 'Talka', teacher: 'Tomas Mokytojas' }];
    const result = await fetchSchoolActivities(
      jsonResponse(200, { ok: true, activities: [], teacherActivities }),
    );
    expect(result.teacherActivities).toEqual(teacherActivities);
  });

  it('be migracijos 011 – aiški klaida, be tinklo – bendra', async () => {
    const missing = jsonResponse(409, { ok: false, error: 'tch.needsMigration' });
    expect(await fetchSchoolActivities(missing)).toEqual({
      ready: false,
      error: 'tch.needsMigration',
    });
    const broken = async () => {
      throw new Error('tinklas');
    };
    expect((await fetchSchoolActivities(broken)).error).toBe('tch.loadFailed');
  });

  it('nauja veikla siunčiama su action create, redaguojama – su update ir id', async () => {
    const activity = { id: 7, title: 'Kiemo talka' };
    const { post, calls } = fakePost({ ok: true, activity });
    const values = {
      title: ' Kiemo talka ',
      date: '2027-01-20',
      time: '14:30',
      hours: '1,5',
      spots: '15',
      classIds: [1],
    };
    expect(await saveSchoolActivity(values, null, post)).toEqual({ activity });
    expect(calls[0].body).toEqual({
      action: 'create',
      title: 'Kiemo talka',
      date: '2027-01-20',
      time: '14:30',
      hours: '1,5',
      spots: 15,
      classIds: [1],
    });
    await saveSchoolActivity(values, 7, post);
    expect(calls[1].body).toMatchObject({ action: 'update', id: 7 });
  });

  it('veikla visai mokyklai siunčiama su schoolWide, sąraše – „Visa mokykla“ vietoj klasių', async () => {
    const { post, calls } = fakePost({ ok: true, activity: { id: 8 } });
    const values = { title: 'Mokyklos mugė', date: '2027-01-20', time: '10:00', hours: '2' };
    await saveSchoolActivity(
      { ...values, spots: '50', classIds: [], schoolWide: true },
      null,
      post,
    );
    expect(calls[0].body).toMatchObject({ classIds: [], schoolWide: true });

    const classes = [{ id: 1, name: '8a' }];
    expect(audienceText({ classIds: [], schoolWide: true }, classes, 'lt')).toBe('Visa mokykla');
    expect(audienceText({ classIds: [1], schoolWide: false }, classes, 'lt')).toBe('Klasės: 8a');
  });

  it('jungiklis rodomas tik tada, kai serveris leidžia', async () => {
    const allowed = jsonResponse(200, { ok: true, activities: [], canSchoolWide: true });
    expect((await fetchSchoolActivities(allowed)).canSchoolWide).toBe(true);
    const denied = jsonResponse(200, { ok: true, activities: [], canSchoolWide: false });
    expect((await fetchSchoolActivities(denied)).canSchoolWide).toBeUndefined();
  });

  it('serverio klaidos prie laukų grąžinamos formai', async () => {
    const { post } = fakePost({ ok: false, errors: { classIds: 'tch.errorClasses' } });
    const values = { title: 'Talka', date: '2027-01-20', hours: '2', spots: '1', classIds: [9] };
    expect(await saveSchoolActivity(values, null, post)).toEqual({
      errors: { classIds: 'tch.errorClasses' },
    });
  });

  it('atšaukimas ir atkūrimas', async () => {
    const { post, calls } = fakePost({ ok: true, activity: { id: 3, cancelled: true } });
    await setSchoolActivityCancelled(3, true, post);
    await setSchoolActivityCancelled(3, false, post);
    expect(calls.map((c) => c.body)).toEqual([
      { action: 'cancel', id: 3 },
      { action: 'restore', id: 3 },
    ]);
    const failed = fakePost({ ok: false }).post;
    expect(await setSchoolActivityCancelled(3, true, failed)).toEqual({ error: 'tch.saveFailed' });
  });

  it('būsena pagal datą', () => {
    expect(activityStatus('2026-12-01', '2026-12-09')).toBe('past');
    expect(activityStatus('2026-12-09', '2026-12-09')).toBe('upcoming');
    expect(listStatus({ date: '2027-01-01', cancelled: true }, '2026-12-09')).toBe('cancelled');
  });

  it('artėjančios viršuje, po jų įvykusios, atšauktos – apačioje', () => {
    const items = [
      { id: 1, date: '2026-12-01' },
      { id: 2, date: '2027-01-05', cancelled: true },
      { id: 3, date: '2027-01-10' },
      { id: 4, date: '2026-12-20' },
    ];
    expect(sortActivities(items, '2026-12-09').map((a) => a.id)).toEqual([4, 3, 1, 2]);
  });

  it('tą pačią dieną anksčiau prasidedanti veikla eina pirma', () => {
    const items = [
      { id: 1, date: '2027-01-10', time: '15:00' },
      { id: 2, date: '2027-01-10', time: '09:30' },
    ];
    expect(sortActivities(items, '2026-12-09').map((a) => a.id)).toEqual([2, 1]);
  });

  it('data rodoma su pradžios laiku, sena veikla be laiko – tik data', () => {
    expect(whenText({ date: '2027-01-20', time: '14:30' }, 'lt')).toMatch(/, 14:30$/);
    expect(whenText({ date: '2027-01-20', time: null }, 'lt')).not.toMatch(/:/);
  });
});
