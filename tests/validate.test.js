import { describe, expect, it } from 'vitest';
import {
  isEmail,
  validateActivity,
  validateInvite,
  validateNewClass,
  validateOrganization,
} from '../src/js/validate.js';
import { messages } from '../src/js/i18n.js';

const TODAY = '2026-12-07';
const goodActivity = {
  title: 'Parko talka',
  category: 'environment',
  district: 'zirmunai',
  address: 'Žirmūnų g. 1',
  date: '2026-12-20',
  time: '10:00',
  spots: '10',
  hours: '1,5',
  description: 'Tvarkysime parką ir sodinsime gėles.',
};

describe('validateActivity', () => {
  it('teisinga forma neturi klaidų (priima ir „1,5“ valandos)', () => {
    expect(validateActivity(goodActivity, TODAY)).toEqual({});
  });

  it('randa tuščius ir netinkamus laukus', () => {
    const errors = validateActivity(
      { ...goodActivity, title: 'abc', date: '2026-12-01', spots: '0', hours: '1.3' },
      TODAY,
    );
    expect(Object.keys(errors).sort()).toEqual(['date', 'hours', 'spots', 'title']);
    expect(Object.keys(validateActivity({}, TODAY))).toHaveLength(9);
  });
});

describe('validateOrganization', () => {
  const good = {
    orgName: 'Gyvūnų draugai',
    orgCode: '123456789',
    person: 'Ona',
    email: 'ona@org.lt',
    phone: '+370 600 00000',
  };

  it('teisinga paraiška', () => {
    expect(validateOrganization(good)).toEqual({});
  });

  it('kodas – 9 skaitmenys, telefonas – skaitmenys', () => {
    const errors = validateOrganization({ ...good, orgCode: '12345', phone: 'skambink' });
    expect(Object.keys(errors).sort()).toEqual(['orgCode', 'phone']);
  });
});

describe('kiti patikrinimai', () => {
  it('el. paštas', () => {
    expect(isEmail(' ona@mokykla.lt ')).toBe(true);
    expect(isEmail('ona@')).toBe(false);
  });

  it('mokytojo kvietimas neleidžia to paties el. pašto du kartus', () => {
    expect(validateInvite({ email: 'A@b.lt', classId: '5a' }, ['a@b.lt'])).toEqual({
      email: 'schools.errorInvited',
    });
    expect(validateInvite({ email: 'a@b.lt', classId: '' }).classId).toBe('schools.errorClass');
  });

  it('nauja klasė', () => {
    expect(validateNewClass({ className: '7b', school: 'Gimnazija' })).toEqual({});
    expect(Object.keys(validateNewClass({ className: '12345678901', school: ' ' }))).toEqual([
      'className',
      'school',
    ]);
  });

  it('visi klaidų raktai turi vertimus', () => {
    const keys = [
      ...Object.values(validateActivity({}, TODAY)),
      ...Object.values(validateOrganization({})),
      ...Object.values(validateInvite({}, [])),
      ...Object.values(validateNewClass({})),
      'schools.errorInvited',
    ];
    for (const key of keys) {
      expect(messages.lt[key], key).toBeTruthy();
      expect(messages.en[key], key).toBeTruthy();
    }
  });
});
