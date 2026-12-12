// Slinkimo eigos juosta kairėje (pagrindiniame puslapyje ir puslapyje „Mokytojams“): plona linija, kuri pildosi slenkant puslapį žemyn.
// Užpildo apačioje juda du lapeliai, tokie patys kaip logotipe.
// Juosta tik dekoratyvi: ekrano skaitytuvai jos nemato (aria-hidden), pelė pro ją „praeina“.

/** Sukuria tuščią elementą su klase. */
function part(tag, className) {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}

/**
 * Kokia puslapio dalis jau nuslinkta (0–1).
 * `scrollY` – kiek nuslinkta, `pageHeight` – viso puslapio aukštis, `viewHeight` – lango aukštis.
 */
export function scrollShare(scrollY, pageHeight, viewHeight) {
  const scrollable = pageHeight - viewHeight;
  if (scrollable <= 0) return 0;
  return Math.min(1, Math.max(0, scrollY / scrollable));
}

/** Prideda juostą į puslapį ir atnaujina ją slenkant. */
export function setupScrollProgress(header) {
  const bar = part('div', 'h-scroll-progress');
  bar.setAttribute('aria-hidden', 'true');
  const fill = part('div', 'h-scroll-progress-fill');
  fill.append(part('span', 'h-scroll-progress-leaf'), part('span', 'h-scroll-progress-leaf'));
  bar.append(fill);
  document.body.append(bar);

  // Atnaujiname ne dažniau nei kartą per kadrą.
  let waiting = false;
  const update = () => {
    waiting = false;
    const root = document.documentElement;
    const share = scrollShare(globalThis.scrollY, root.scrollHeight, globalThis.innerHeight);
    bar.style.setProperty('--scroll-share', share.toFixed(4));
  };
  const requestUpdate = () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(update);
  };
  // Linija prasideda ties viršaus apačia, todėl pamatuojame viršaus aukštį.
  const measure = () => {
    if (header) bar.style.setProperty('--scroll-progress-top', `${header.offsetHeight}px`);
    requestUpdate();
  };

  globalThis.addEventListener('scroll', requestUpdate, { passive: true });
  globalThis.addEventListener('resize', measure);
  globalThis.addEventListener('load', measure);
  measure();
}
