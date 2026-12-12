// Bendros animacijų pagalbinės funkcijos: ar vartotojas nenori judesio ir
// elementų atsiradimas slenkant puslapį (scroll reveal).

/** Ar sistemoje įjungta „mažiau judesio“. Tada animacijų nerodome. */
export function prefersReducedMotion() {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Elementai švelniai atsiranda (iškyla), kai pasiekia ekraną.
 * `groups` – sąrašas { selector, stagger }: stagger=true reiškia, kad kiekvienas rastas
 * elementas atsiranda šiek tiek vėliau už ankstesnį (pvz. sąrašo punktai).
 * `repeat: true` – kai elementas visai išeina iš ekrano, jis vėl paslepiamas, todėl
 * grįžus atgal iškyla iš naujo (kaip pagrindiniame puslapyje).
 * Be JavaScript ar su „mažiau judesio“ viskas tiesiog matoma iš karto.
 */
export function setupReveal(groups, root = document, { repeat = false } = {}) {
  if (prefersReducedMotion() || !('IntersectionObserver' in globalThis)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -10% 0px', threshold: 0.12 },
  );

  // Antras stebėtojas (be paraštės) sužino, kada elementas visai dingo iš ekrano.
  const exitObserver = repeat ? onLeaveScreen((node) => resetReveal(node, observer)) : null;

  for (const { selector, stagger = false } of groups) {
    root.querySelectorAll(selector).forEach((node, index) => {
      node.classList.add('reveal');
      if (stagger) node.style.setProperty('--reveal-i', String(index));
      observer.observe(node);
      exitObserver?.observe(node);
    });
  }
  return observer;
}

/** Paslepia elementą ir vėl laukia, kol jis pasirodys ekrane. */
function resetReveal(node, observer) {
  if (!node.classList.contains('is-visible')) return;
  node.classList.remove('is-visible');
  observer.observe(node);
}

/** Stebėtojas, kuris iškviečia `callback(node)`, kai elementas visai išeina iš ekrano. */
export function onLeaveScreen(callback) {
  return new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) callback(entry.target);
    }
  });
}

/** Iš naujo paleidžia CSS animaciją, pridėdama klasę (pvz. 'is-flash'). */
export function replayClass(element, className) {
  if (!element) return;
  element.classList.remove(className);
  void element.getBoundingClientRect(); // priverčia naršyklę pradėti animaciją iš naujo
  element.classList.add(className);
}

/**
 * Skaičius tekste „suskaičiuoja“ nuo 0 iki tikros reikšmės (pvz. „68 %“).
 * Jei puslapis tuo metu pats perrašo tekstą (pvz. pakeitus kalbą), sustojame.
 */
export function countUp(node, { duration = 1000, delay = 0 } = {}) {
  const finalText = node.textContent;
  const match = finalText.match(/\d+/);
  if (!match) return;
  const end = Number(match[0]);
  let shown = finalText.replace(match[0], '0');
  node.textContent = shown;

  let start = 0;
  const step = (now) => {
    if (node.textContent !== shown) return; // tekstą jau pakeitė kitas kodas
    start ||= now + delay;
    const progress = Math.min(1, Math.max(0, (now - start) / duration));
    const eased = 1 - (1 - progress) ** 3; // pradžioje greitai, pabaigoje lėtai
    shown = finalText.replace(match[0], String(Math.round(end * eased)));
    node.textContent = shown;
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Kodo raidės kurį laiką „sukasi“ kaip lošimo automate, kol sustoja į tikrą kodą.
 * Raidės sustoja po vieną iš kairės į dešinę.
 */
export function scrambleText(node, { duration = 900, delay = 0 } = {}) {
  const finalText = node.textContent;
  if (!finalText) return;
  const symbols = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let shown = finalText;
  let start = 0;
  const step = (now) => {
    if (node.textContent !== shown) return;
    start ||= now + delay;
    const progress = Math.max(0, (now - start) / duration);
    const settled = Math.floor(progress * finalText.length); // kiek raidžių jau sustojo
    shown = [...finalText]
      .map((char, i) => {
        if (i < settled || char === ' ' || char === '-') return char;
        return symbols[Math.floor(Math.random() * symbols.length)];
      })
      .join('');
    node.textContent = shown;
    if (settled < finalText.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Kai tamsi kortelė visai išeina iš ekrano, o paskui vėl grįžta,
 * skaičiai (`numberSelector`) vėl suskaičiuoja ir juosta vėl prisipildo.
 */
export function replayCardOnReturn(card, numberSelector) {
  if (!card || prefersReducedMotion() || !('IntersectionObserver' in globalThis)) return;
  let left = false;
  // Kortelei dingus iš ekrano juostą „ištuštiname“ (to nesimato).
  onLeaveScreen(() => {
    left = true;
    card.classList.add('is-filling');
  }).observe(card);
  new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting || !left) return;
      left = false;
      setTimeout(() => card.classList.remove('is-filling'), 150);
      card.querySelectorAll(numberSelector).forEach((node) => countUp(node, { delay: 150 }));
    },
    { threshold: 0.3 },
  ).observe(card);
}

/**
 * Bendros vidinių puslapių animacijos (mokykloms, mokytojams, organizacijoms,
 * veiklos, privatumas). Viršaus įžanga daroma CSS (pages.css), čia – tai,
 * kam reikia JavaScript: atsiradimas slenkant, skaičiai ir juostos.
 * `repeat: true` – animacijos kartojasi, kai grįžti slinkdamas (kaip pagrindiniame puslapyje).
 */
export function setupPageMotion({ repeat = false } = {}) {
  if (prefersReducedMotion()) return;

  // Tamsi kortelė viršuje: skaičiai suskaičiuoja, juosta prisipildo, kodas „susisuka“.
  const heroCard = document.querySelector('.p-hero .p-dark-card');
  if (heroCard) {
    heroCard.querySelectorAll('.p-stats dd').forEach((dd) => countUp(dd, { delay: 450 }));
    heroCard.querySelectorAll('.t-code').forEach((code) => scrambleText(code, { delay: 450 }));
    heroCard.classList.add('is-filling');
    setTimeout(() => heroCard.classList.remove('is-filling'), 550);
    if (repeat) replayCardOnReturn(heroCard, '.p-stats dd');
  }

  // Veiklų skaičius („14 veiklų“) suskaičiuoja nuo nulio.
  document.querySelectorAll('.a-total').forEach((total) => countUp(total, { delay: 300 }));

  setupReveal(
    [
      { selector: '.p-section .p-head, .h-faq-head, .h-faq, .p-cta-inner' },
      { selector: '.p-section > .h-wrap > .p-panel, .p-split > *, .a-notify > *' },
      { selector: '.p-steps > li', stagger: true },
      { selector: '.p-prose > :nth-child(n + 3)' },
    ],
    document,
    { repeat },
  );
}
