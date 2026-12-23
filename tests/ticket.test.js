// Bilieto trumpi tekstai, kuriuos rodo ir mokinio žemėlapis.
import { describe, expect, it } from 'vitest';
import { hoursText, shortDate } from '../src/js/ticket.js';

describe('shortDate', () => {
  it('lietuviškai ir angliškai', () => {
    expect(shortDate('2027-01-09', 'lt')).toBe('sau. 9');
    expect(shortDate('2027-12-20', 'lt')).toBe('gruod. 20');
    expect(shortDate('2027-01-09', 'en')).toBe('9 Jan');
  });
});

describe('hoursText', () => {
  it('lietuviškai – kablelis, angliškai – taškas', () => {
    expect(hoursText(1.5, 'lt')).toBe('+1,5 val.');
    expect(hoursText(1.5, 'en')).toBe('+1.5 h');
    expect(hoursText(2)).toBe('+2 val.');
  });
});
