import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enhanceSelect } from '../src/js/select.js';

function makeSelect() {
  document.body.innerHTML = `
    <form>
      <label>
        <span>Sritis</span>
        <select name="category" required>
          <option value="">Pasirinkite sritį</option>
          <option value="animals">Gyvūnai</option>
          <option value="sport">Sportas</option>
        </select>
      </label>
    </form>`;
  return enhanceSelect(document.querySelector('select'));
}

const key = (target, k) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

describe('enhanceSelect', () => {
  let ui;
  beforeEach(() => {
    ui = makeSelect();
  });

  it('rodo pasirinktą reikšmę ir lauko pavadinimą', () => {
    expect(ui.button.textContent).toBe('Pasirinkite sritį');
    expect(ui.button.getAttribute('aria-labelledby')).toContain(
      document.querySelector('label span').id,
    );
    expect(ui.wrap.classList.contains('is-placeholder')).toBe(true);
  });

  it('paspaudus atsidaro sąrašas su visais įrašais', () => {
    ui.button.click();
    expect(ui.button.getAttribute('aria-expanded')).toBe('true');
    expect(ui.list.hidden).toBe(false);
    expect(ui.list.querySelectorAll('[role="option"]')).toHaveLength(3);
  });

  it('su klaviatūra pasirenka įrašą ir paleidžia change', () => {
    const onChange = vi.fn();
    ui.select.addEventListener('change', onChange);
    key(ui.button, 'ArrowDown');
    key(ui.list, 'ArrowDown');
    key(ui.list, 'ArrowDown');
    key(ui.list, 'Enter');
    expect(ui.select.value).toBe('sport');
    expect(ui.button.textContent).toBe('Sportas');
    expect(ui.list.hidden).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('Esc uždaro be pakeitimų', () => {
    key(ui.button, 'Enter');
    key(ui.list, 'ArrowDown');
    key(ui.list, 'Escape');
    expect(ui.list.hidden).toBe(true);
    expect(ui.select.value).toBe('');
  });

  it('raidė peršoka prie tinkamo įrašo', () => {
    key(ui.button, 'Enter');
    key(ui.list, 'g');
    key(ui.list, 'Enter');
    expect(ui.select.value).toBe('animals');
  });

  it('atsinaujina, kai kitas kodas pakeičia reikšmę', () => {
    ui.select.value = 'animals';
    expect(ui.button.textContent).toBe('Gyvūnai');
  });

  it('perima klaidos žymę iš tikro lauko', async () => {
    ui.select.setAttribute('aria-invalid', 'true');
    await Promise.resolve();
    expect(ui.button.getAttribute('aria-invalid')).toBe('true');
  });
});
