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
 * Be JavaScript ar su „mažiau judesio“ viskas tiesiog matoma iš karto.
 */
export function setupReveal(groups, root = document) {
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

  for (const { selector, stagger = false } of groups) {
    root.querySelectorAll(selector).forEach((node, index) => {
      node.classList.add('reveal');
      if (stagger) node.style.setProperty('--reveal-i', String(index));
      observer.observe(node);
    });
  }
  return observer;
}

/** Iš naujo paleidžia CSS animaciją, pridėdama klasę (pvz. 'is-flash'). */
export function replayClass(element, className) {
  if (!element) return;
  element.classList.remove(className);
  void element.getBoundingClientRect(); // priverčia naršyklę pradėti animaciją iš naujo
  element.classList.add(className);
}
