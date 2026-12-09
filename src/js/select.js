// Gražus pasirinkimų sąrašas vietoj naršyklės <select>.
//
// Tikras <select> lieka puslapyje (paslėptas): jame saugoma reikšmė, jį skaito
// formos ir kitas kodas. Mes tik nupiešiame savo mygtuką ir sąrašą, o pasirinkus
// įrašome reikšmę į <select> ir paleidžiame įprastą „change“ įvykį.
//
// Prieinamumas (WCAG): mygtukas + role="listbox" sąrašas, veikia su klaviatūra
// (rodyklės, Enter, Tarpas, Esc, Home/End, pirma raidė), ekrano skaitytuvas
// girdi lauko pavadinimą ir pasirinktą reikšmę.

let counter = 0;
const nextId = (prefix) => `${prefix}-${++counter}`;

const CHEVRON =
  '<svg class="c-select-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const CHECK =
  '<svg class="c-select-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/** Pagražina visus <select> nurodytoje vietoje (pagal nutylėjimą – visame puslapyje). */
export function enhanceSelects(root = document) {
  return [...root.querySelectorAll('select:not([data-enhanced])')].map(enhanceSelect);
}

/** Vieną <select> paverčia gražiu sąrašu. Grąžina valdiklį (naudinga testams). */
export function enhanceSelect(select) {
  select.dataset.enhanced = 'true';

  const wrap = document.createElement('div');
  wrap.className = 'c-select';
  select.before(wrap);

  // Mygtukas eina PRIEŠ <select>, todėl <label> paspaudimas jį ir pasiekia.
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'c-select-button';
  button.id = nextId('c-select-button');
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');

  const valueText = document.createElement('span');
  valueText.className = 'c-select-value';
  valueText.id = nextId('c-select-value');
  button.append(valueText);
  button.insertAdjacentHTML('beforeend', CHEVRON);

  const list = document.createElement('ul');
  list.className = 'c-select-list';
  list.id = nextId('c-select-list');
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  list.hidden = true;
  button.setAttribute('aria-controls', list.id);

  wrap.append(button, list, select);
  select.classList.add('c-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  // Lauko pavadinimas – iš <label> teksto (jei jis yra), tada pasirinkta reikšmė.
  const label = select.closest('label');
  const labelText = label?.querySelector('span');
  if (labelText) {
    labelText.id ||= nextId('c-select-label');
    button.setAttribute('aria-labelledby', `${labelText.id} ${valueText.id}`);
    list.setAttribute('aria-labelledby', labelText.id);
  }
  const describedBy = select.getAttribute('aria-describedby');
  if (describedBy) button.setAttribute('aria-describedby', describedBy);

  // Paspaudus ant <label> teksto – tik fokusuojame mygtuką, sąrašo neatidarome.
  label?.addEventListener('click', (event) => {
    if (button.contains(event.target) || list.contains(event.target)) return;
    event.preventDefault();
    button.focus();
  });

  // Jei kitas kodas fokusuoja <select> (pvz. pirmas klaidingas laukas), fokusuojame mygtuką.
  select.focus = (options) => button.focus(options);

  let active = -1; // kuris įrašas dabar paryškintas klaviatūra
  let typed = '';
  let typedTimer = 0;

  const options = () => [...select.options];
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';

  /** Atnaujina mygtuko tekstą ir būseną pagal tikrą <select>. */
  function refresh() {
    const chosen = select.options[select.selectedIndex];
    valueText.textContent = chosen?.textContent ?? '';
    // Privalomo lauko tuščias įrašas („Pasirinkite…“) rodomas pilkesne spalva
    wrap.classList.toggle('is-placeholder', select.required && (!chosen || chosen.value === ''));
    button.disabled = select.disabled;
    const invalid = select.getAttribute('aria-invalid');
    if (invalid) button.setAttribute('aria-invalid', invalid);
    else button.removeAttribute('aria-invalid');
    if (isOpen()) renderOptions();
  }

  function renderOptions() {
    list.replaceChildren(
      ...options().map((option, index) => {
        const item = document.createElement('li');
        item.id = `${list.id}-${index}`;
        item.className = 'c-select-option';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', String(index === select.selectedIndex));
        if (option.disabled) item.setAttribute('aria-disabled', 'true');
        item.style.setProperty('--i', String(Math.min(index, 8)));
        const text = document.createElement('span');
        text.textContent = option.textContent;
        item.append(text);
        item.insertAdjacentHTML('beforeend', CHECK);
        item.addEventListener('click', () => choose(index));
        item.addEventListener('pointermove', () => setActive(index, false));
        return item;
      }),
    );
    setActive(active, false);
  }

  function setActive(index, scroll = true) {
    active = index;
    list.querySelectorAll('.c-select-option').forEach((item, i) => {
      item.classList.toggle('is-active', i === index);
    });
    const item = list.children[index];
    if (item) {
      list.setAttribute('aria-activedescendant', item.id);
      if (scroll) item.scrollIntoView?.({ block: 'nearest' });
    } else {
      list.removeAttribute('aria-activedescendant');
    }
  }

  /** Perkelia paryškinimą per `step` įrašų, praleisdamas neaktyvius. */
  function move(step) {
    const all = options();
    let index = active;
    for (let tries = 0; tries < all.length; tries++) {
      index = Math.min(all.length - 1, Math.max(0, index + step));
      if (!all[index].disabled) break;
    }
    setActive(index);
  }

  function open() {
    if (isOpen() || select.disabled) return;
    active = Math.max(0, select.selectedIndex);
    renderOptions();
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    wrap.classList.add('is-open');
    // Jei apačioje mažai vietos – sąrašas atsidaro į viršų
    const box = button.getBoundingClientRect();
    const spaceBelow = globalThis.innerHeight - box.bottom;
    wrap.classList.toggle('is-up', spaceBelow < 300 && box.top > spaceBelow);
    list.focus({ preventScroll: true });
    setActive(active);
    document.addEventListener('pointerdown', onOutside, true);
  }

  function close(focusButton = true) {
    if (!isOpen()) return;
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    wrap.classList.remove('is-open');
    document.removeEventListener('pointerdown', onOutside, true);
    if (focusButton) button.focus();
  }

  function choose(index) {
    const option = select.options[index];
    if (!option || option.disabled) return;
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    close();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
      wrap.classList.remove('is-picked');
      void wrap.offsetWidth; // iš naujo paleidžia „pasirinkta“ animaciją
      wrap.classList.add('is-picked');
    }
  }

  function onOutside(event) {
    if (!wrap.contains(event.target)) close(false);
  }

  /** Paspaudus raidę – peršokame prie įrašo, kuris ja prasideda. */
  function typeAhead(key) {
    clearTimeout(typedTimer);
    typed += key.toLowerCase();
    typedTimer = setTimeout(() => (typed = ''), 600);
    const index = options().findIndex(
      (option) => !option.disabled && option.textContent.trim().toLowerCase().startsWith(typed),
    );
    if (index >= 0) setActive(index);
  }

  button.addEventListener('click', () => (isOpen() ? close() : open()));

  button.addEventListener('keydown', (event) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      open();
    }
  });

  list.addEventListener('keydown', (event) => {
    const actions = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      Home: () => setActive(0),
      End: () => setActive(select.options.length - 1),
      Enter: () => choose(active),
      ' ': () => choose(active),
      Escape: () => close(),
      Tab: () => close(),
    };
    const action = actions[event.key];
    if (action) {
      if (event.key !== 'Tab') event.preventDefault();
      action();
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      typeAhead(event.key);
    }
  });

  list.addEventListener('focusout', (event) => {
    if (!wrap.contains(event.relatedTarget)) close(false);
  });

  // Kitas kodas gali pakeisti <select> reikšmę (select.value = ...) – tada atnaujiname
  // mygtuką. Tam „apgaubiame“ šio <select> value ir selectedIndex savybes.
  for (const property of ['value', 'selectedIndex']) {
    const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, property);
    Object.defineProperty(select, property, {
      configurable: true,
      get() {
        return native.get.call(this);
      },
      set(next) {
        native.set.call(this, next);
        refresh();
      },
    });
  }

  // Pasikeitė įrašai (pvz. pakeista kalba) ar klaidos žymė – perpiešiame.
  new MutationObserver(refresh).observe(select, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-invalid', 'disabled'],
  });
  select.addEventListener('change', refresh);
  select.form?.addEventListener('reset', () => setTimeout(refresh));

  refresh();
  return { wrap, button, list, select, open, close, refresh };
}
