// Mokyklos laukas su pasiūlymais (registracijos formoje).
//
// Mokinys (ar mokytojas) rašo mokyklos pavadinimą, o po lauku atsiranda registruotų mokyklų sąrašas,
// atfiltruotas pagal tai, ką jis jau parašė. Galima pasirinkti iš sąrašo arba tiesiog
// parašyti pavadinimą pačiam (jei mokyklos sąraše dar nėra).
//
// Prieinamumas (WCAG): įvesties laukas su role="combobox", sąrašas role="listbox",
// veikia su klaviatūra (rodyklės aukštyn/žemyn, Enter, Esc), ekrano skaitytuvui
// pranešame, kiek mokyklų rasta. Išvaizda – ta pati kaip select.js sąrašo.

import { searchText } from './searchText.js';

const MAX_SHOWN = 8; // daugiau pasiūlymų telefone netelpa

/**
 * Atrenka mokyklas, kurių pavadinime yra visi parašyti žodžiai (bet kokia tvarka).
 * Pirma rodomos tos, kurių pavadinimas ar kuris nors žodis prasideda parašytu tekstu.
 * Tuščias tekstas – grąžiname tuščią sąrašą (nieko nesiūlome, kol mokinys nepradėjo rašyti).
 */
export function matchSchools(names, query, limit = MAX_SHOWN) {
  const words = searchText(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const first = words[0];
  const scored = [];
  for (const name of names) {
    const plain = searchText(name);
    if (!words.every((word) => plain.includes(word))) continue;
    let score = 2; // žodis kažkur pavadinimo viduryje
    if (plain.startsWith(first)) score = 0;
    else if (plain.split(' ').some((part) => part.startsWith(first))) score = 1;
    scored.push({ name, score });
  }
  scored.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, 'lt'));
  return scored.slice(0, limit).map((item) => item.name);
}

/** Patvirtintų mokyklų pavadinimai iš serverio. Nepavykus – tuščias sąrašas: laukas lieka paprastas. */
export async function fetchSchoolNames(fetcher = globalThis.fetch) {
  try {
    const data = await (await fetcher('/api/mokyklos.php')).json();
    return Array.isArray(data.schools) ? data.schools : [];
  } catch {
    return [];
  }
}

let counter = 0;

/**
 * Prijungia pasiūlymus prie mokyklos įvesties lauko.
 * - getNames(): dabartinis mokyklų sąrašas (gali būti tuščias, kol dar neatsiųstas);
 * - isActive(): ar pasiūlymus dabar rodyti (pvz. tik mokiniui);
 * - announce(count): tekstas ekrano skaitytuvui, kiek mokyklų rasta.
 * Grąžina valdiklį (naudinga testams).
 */
export function setupSchoolPicker(input, { getNames, isActive = () => true, announce }) {
  const id = `school-list-${++counter}`;
  const wrap = document.createElement('div');
  wrap.className = 'c-select c-combo';
  input.before(wrap);

  const list = document.createElement('ul');
  list.className = 'c-select-list';
  list.id = id;
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  const label = input.closest('label')?.querySelector('span');
  if (label) {
    label.id ||= `${id}-label`;
    list.setAttribute('aria-labelledby', label.id);
  }

  // Ekrano skaitytuvas išgirsta, kiek mokyklų rasta.
  const status = document.createElement('span');
  status.className = 'h-sr';
  status.setAttribute('role', 'status');

  wrap.append(input, list, status);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', id);
  input.setAttribute('aria-expanded', 'false');
  input.autocomplete = 'off'; // kad naršyklės pasiūlymai neuždengtų mūsų sąrašo

  let shown = []; // dabar rodomi pavadinimai
  let active = -1; // kuris paryškintas klaviatūra

  const isOpen = () => !list.hidden;

  function setActive(index) {
    active = index;
    [...list.children].forEach((item, i) => item.classList.toggle('is-active', i === index));
    const item = list.children[index];
    if (item) {
      input.setAttribute('aria-activedescendant', item.id);
      item.scrollIntoView?.({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function close() {
    list.hidden = true;
    wrap.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    setActive(-1);
  }

  /** Perpiešia sąrašą pagal tai, kas parašyta lauke. */
  function update() {
    shown = isActive() ? matchSchools(getNames(), input.value) : [];
    // Jei parašyta lygiai tokia mokykla, kaip vienintelė sąraše, sąrašo nebereikia.
    const exact = shown.length === 1 && searchText(shown[0]) === searchText(input.value);
    if (shown.length === 0 || exact) {
      close();
      status.textContent = '';
      return;
    }
    list.replaceChildren(
      ...shown.map((name, index) => {
        const item = document.createElement('li');
        item.id = `${id}-${index}`;
        item.className = 'c-select-option';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        item.style.setProperty('--i', String(index));
        item.textContent = name;
        // pointerdown, o ne click: kitaip laukas prarastų fokusą ir sąrašas užsidarytų anksčiau.
        item.addEventListener('pointerdown', (event) => {
          event.preventDefault();
          choose(index);
        });
        item.addEventListener('pointermove', () => setActive(index));
        return item;
      }),
    );
    list.hidden = false;
    wrap.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
    setActive(-1);
    status.textContent = announce ? announce(shown.length) : '';
  }

  function choose(index) {
    const name = shown[index];
    if (name === undefined) return;
    input.value = name;
    close();
    // Kad kitas kodas (pvz. klaidų tikrinimas) sužinotų apie pasikeitimą.
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  input.addEventListener('input', update);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!isOpen()) update();
      if (!isOpen()) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const last = shown.length - 1;
      setActive(active + step > last ? 0 : active + step < 0 ? last : active + step);
    } else if (event.key === 'Enter' && isOpen() && active >= 0) {
      event.preventDefault(); // pasirenkame mokyklą, formos dar nesiunčiame
      choose(active);
    } else if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      close();
    }
  });

  return { wrap, input, list, status, update, close };
}
