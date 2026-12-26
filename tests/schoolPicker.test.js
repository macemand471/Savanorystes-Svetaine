import { beforeEach, describe, expect, it } from 'vitest';
import { matchSchools, setupSchoolPicker } from '../src/js/school-picker.js';
import { searchText } from '../src/js/searchText.js';

const SCHOOLS = [
  'Vilniaus Žirmūnų gimnazija',
  'Vilniaus Antakalnio gimnazija',
  'Vilniaus licėjus',
  'Šeškinės progimnazija',
  'Žvėryno gimnazija',
];

describe('matchSchools', () => {
  it('tuščias tekstas – nieko nesiūlo', () => {
    expect(matchSchools(SCHOOLS, '  ')).toEqual([]);
  });

  it('randa nepaisant didžiųjų raidžių ir lietuviškų ženklų', () => {
    expect(matchSchools(SCHOOLS, 'zirmun')).toEqual(['Vilniaus Žirmūnų gimnazija']);
    expect(matchSchools(SCHOOLS, 'ŠEŠK')).toEqual(['Šeškinės progimnazija']);
  });

  it('visi žodžiai turi būti pavadinime, bet bet kokia tvarka', () => {
    expect(matchSchools(SCHOOLS, 'gimnazija antakal')).toEqual(['Vilniaus Antakalnio gimnazija']);
  });

  it('pirmiausia rodo tas, kurios prasideda parašytu tekstu', () => {
    // „progimnazija“ tik turi „gimn“ viduje, todėl eina paskutinė
    expect(matchSchools(SCHOOLS, 'gimn').at(-1)).toBe('Šeškinės progimnazija');
    expect(matchSchools(SCHOOLS, 'zv')).toEqual(['Žvėryno gimnazija']);
    expect(matchSchools(['Antakalnio pradinė', 'Vilniaus Antakalnio gimnazija'], 'vil')[0]).toBe(
      'Vilniaus Antakalnio gimnazija',
    );
  });

  it('riboja pasiūlymų skaičių', () => {
    expect(matchSchools(SCHOOLS, 'a', 2)).toHaveLength(2);
  });

  it('searchText nuima lietuviškas raides, kabutes ir tarpus', () => {
    expect(searchText('  „Ąžuolo“   gimnazija ')).toBe('azuolo gimnazija');
  });
});

describe('setupSchoolPicker', () => {
  let ui;
  let active;
  const type = (text) => {
    ui.input.value = text;
    ui.input.dispatchEvent(new Event('input'));
  };
  const key = (k) =>
    ui.input.dispatchEvent(new KeyboardEvent('keydown', { key: k, cancelable: true }));

  beforeEach(() => {
    active = true;
    document.body.innerHTML = '<label><span>Mokykla</span><input name="placeName" /></label>';
    ui = setupSchoolPicker(document.querySelector('input'), {
      getNames: () => SCHOOLS,
      isActive: () => active,
      announce: (n) => `Rasta: ${n}`,
    });
  });

  it('rašant rodo atfiltruotą sąrašą', () => {
    type('vilniaus');
    expect(ui.list.hidden).toBe(false);
    expect(ui.input.getAttribute('aria-expanded')).toBe('true');
    expect([...ui.list.children].map((li) => li.textContent)).toHaveLength(3);
    expect(ui.status.textContent).toBe('Rasta: 3');
  });

  it('rodyklėmis ir Enter pasirenkama mokykla', () => {
    type('gimnazija');
    key('ArrowDown');
    const first = ui.list.children[0];
    expect(ui.input.getAttribute('aria-activedescendant')).toBe(first.id);
    key('Enter');
    expect(ui.input.value).toBe(first.textContent);
    expect(ui.list.hidden).toBe(true);
  });

  it('paspaudus ant pasiūlymo įrašomas pavadinimas', () => {
    type('licėj');
    ui.list.children[0].dispatchEvent(new Event('pointerdown', { cancelable: true }));
    expect(ui.input.value).toBe('Vilniaus licėjus');
    expect(ui.list.hidden).toBe(true);
  });

  it('galima įrašyti ir mokyklą, kurios sąraše nėra', () => {
    type('Mano nauja mokykla');
    expect(ui.list.hidden).toBe(true);
    expect(ui.input.value).toBe('Mano nauja mokykla');
  });

  it('Esc uždaro sąrašą', () => {
    type('vilniaus');
    key('Escape');
    expect(ui.list.hidden).toBe(true);
  });

  it('kai išjungta (ne mokinys) – nieko nesiūlo', () => {
    active = false;
    type('vilniaus');
    expect(ui.list.hidden).toBe(true);
  });
});
