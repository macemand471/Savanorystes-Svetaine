import { describe, expect, it, vi } from 'vitest';
import {
  activityFromNext,
  activityUrl,
  readActivityParam,
  shareActivity,
} from '../src/js/share.js';
import { createTicket } from '../src/js/ticket.js';
import { opportunities } from './fixtures/opportunities.js';

const item = opportunities[0];

describe('veiklos nuoroda', () => {
  it('veda į viešą veiklų puslapį ir perskaitoma atgal', () => {
    const url = activityUrl(5, 'https://voluntis.lt');
    expect(url).toBe('https://voluntis.lt/veiklos?veikla=5');
    expect(readActivityParam(new URL(url).search)).toBe(5);
  });

  it('netinkamą ID ignoruoja', () => {
    for (const search of ['', '?veikla=', '?veikla=abc', '?veikla=-1', '?veikla=1.5', '?veikla=0'])
      expect(readActivityParam(search)).toBeNull();
  });
});

describe('activityFromNext', () => {
  it('veiklą randa tik mokinio veiklų nuorodoje', () => {
    expect(activityFromNext('/mokinys/veiklos?veikla=5')).toBe(5);
    expect(activityFromNext('/mokinys?kodas=K7B4QX')).toBeNull();
    expect(activityFromNext('//blogas.lt/mokinys/veiklos?veikla=5')).toBeNull();
    expect(activityFromNext(null)).toBeNull();
  });
});

describe('shareActivity', () => {
  const failing = (name) => vi.fn().mockRejectedValue(Object.assign(new Error(name), { name }));
  const clipboard = () => ({ writeText: vi.fn().mockResolvedValue() });

  it('atidaro telefono dalinimosi langą su veiklos nuoroda', async () => {
    const nav = { share: vi.fn().mockResolvedValue(), clipboard: clipboard() };
    expect(await shareActivity(item, 'lt', nav)).toBe('shared');
    expect(nav.share.mock.calls[0][0]).toMatchObject({
      title: item.title.lt,
      url: activityUrl(item.id),
    });
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('uždarius langą nieko nekopijuoja', async () => {
    const nav = { share: failing('AbortError'), clipboard: clipboard() };
    expect(await shareActivity(item, 'lt', nav)).toBe('cancelled');
    expect(nav.clipboard.writeText).not.toHaveBeenCalled();
  });

  it('kai lango nėra arba jis neveikia – nukopijuoja nuorodą', async () => {
    for (const share of [undefined, failing('NotAllowedError')]) {
      const nav = { share, clipboard: clipboard() };
      expect(await shareActivity(item, 'lt', nav)).toBe('copied');
      expect(nav.clipboard.writeText).toHaveBeenCalledWith(activityUrl(item.id));
    }
  });

  it('praneša, kai nepavyko ir nukopijuoti', async () => {
    expect(await shareActivity(item, 'lt', {})).toBe('failed');
  });
});

describe('bilieto mygtukas „Dalintis“', () => {
  it('rodomas tik ten, kur dalintis leidžiama', () => {
    expect(createTicket(item, 'lt').querySelector('.v-share')).toBeNull();
    const onShare = vi.fn();
    const ticket = createTicket(item, 'lt', { onShare });
    ticket.querySelector('.v-share').click();
    expect(onShare).toHaveBeenCalledWith(item, ticket.querySelector('[role="status"]'));
  });
});
