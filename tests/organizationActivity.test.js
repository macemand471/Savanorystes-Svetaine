// Vienos veiklos puslapis organizacijai: kas rodoma prieš veiklą, po jos ir kai dalyvių rodyti negalima.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync('organizacija/veikla.html', 'utf8');
const person = { id: 7, name: 'Ugnė Bandomoji', grade: 8, status: 'registered', hours: null };
const activity = {
  id: 5,
  title: 'Šunų vedžiojimas',
  category: 'animals',
  district: 'antakalnis',
  address: 'Antakalnio g. 1',
  date: '2026-12-20',
  time: '10:00',
  spots: 5,
  hours: 2.5,
  description: 'Vedžiosime šunis parke.',
  status: 'past',
  cancelled: false,
  registered: 1,
};

/** Atidaro puslapį su tokiu serverio atsakymu. */
async function open(people, status = 200) {
  vi.resetModules();
  document.documentElement.lang = 'lt';
  document.body.innerHTML = html.slice(html.indexOf('<main'), html.indexOf('</body>'));
  document.body.dataset.area = 'organization';
  globalThis.history.replaceState(null, '', '/organizacija/veikla?id=5');
  const json = (data, code = 200) => ({ ok: code === 200, status: code, json: async () => data });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url) =>
      String(url).includes('dalyviai.php')
        ? json({ ok: true, activity, needsRules: false, hidden: null, ...people }, status)
        : json({ ok: true, user: { role: 'organization', organizationApproved: true } }),
    ),
  );
  await import('../src/js/organizationActivity.js');
  await vi.waitFor(() =>
    expect(document.querySelector('[data-oa-note]').textContent).not.toContain('Įkeliama'),
  );
}

const peopleBox = () => document.querySelector('[data-oa-people]');

describe('vienos veiklos puslapis', () => {
  beforeEach(() => vi.unstubAllGlobals());

  it('po veiklos rodo mokinį su klase, tvirtinimo mygtukus ir veiklos informaciją', async () => {
    await open({ participants: [person], canDecide: true });
    expect(peopleBox().textContent).toContain('Ugnė Bandomoji');
    expect(peopleBox().textContent).toContain('8 klasė');
    expect(peopleBox().querySelector('[aria-label="Patvirtinti: Ugnė Bandomoji"]')).not.toBeNull();
    expect(document.querySelector('[data-oa-facts]').textContent).toContain('Antakalnio g. 1');
  });

  it('prieš veiklą mokinius rodo, bet tvirtinti neleidžia', async () => {
    await open({ participants: [person], canDecide: false });
    expect(peopleBox().textContent).toContain('Ugnė Bandomoji');
    expect(peopleBox().querySelector('button')).toBeNull();
  });

  it('kai dalyvių rodyti negalima, paaiškina kodėl', async () => {
    await open({ participants: [], hidden: 'cancelled', canDecide: false });
    expect(peopleBox().textContent).toContain('Veikla atšaukta');
  });

  it('svetimos ar nesančios veiklos nerodo', async () => {
    await open({}, 404);
    expect(document.querySelector('[data-oa-note]').textContent).toContain('neradome');
    expect(document.querySelector('.oa-grid').hidden).toBe(true);
  });
});
