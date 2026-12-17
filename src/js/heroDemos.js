// Pavyzdžiai puslapių „Mokytojams“ ir „Organizacijoms“ viršuje, dešinėje nuo antraštės.
//  - Mokytojams: klasės mokinių valandų sąrašas. Kai pasirodo ekrane, juostos prisipildo,
//    o tada sąrašas persirikiuoja: atsiliekantys mokiniai pakyla į viršų.
//    Mygtukas „Atsiliekantys viršuje“ veikia ir pats: galima perjungti rikiavimą.
//  - Organizacijoms: veiklos bilietas, kuris įskrenda iš dešinės, ir antspaudas
//    „Valandos patvirtintos“, kuris įsisuka ant bilieto.
// Su „mažiau judesio“ nustatymu viskas rodoma iš karto, be animacijų.
import { t } from './i18n.js';
import { el } from './layout.js';
import { prefersReducedMotion } from './motion.js';
import { sampleClassHours, sampleTicket } from '../data/heroDemos.js';

// ---------- Bendra ----------

/** Iškviečia `callback` vieną kartą, kai elementas pirmą kartą pasirodo ekrane. */
function onFirstVisible(node, callback) {
  if (!('IntersectionObserver' in globalThis)) {
    callback();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      callback();
    },
    { threshold: 0.35 },
  );
  observer.observe(node);
}

/** Prideda „Pavyzdiniai duomenys“ užrašą (toks pat kaip mokyklų puslapyje). */
function demoNote(lang) {
  return el('p', 'p-demo-note', t('demo.note', lang));
}

// ---------- Mokytojams: mokinių valandos ----------

/**
 * Mokinio būsena pagal surinktas valandas:
 * 'good' – įvykdė normą, 'progress' – surinko bent pusę, 'behind' – mažiau nei pusę.
 */
export function hoursStatus(hours, norm) {
  if (hours >= norm) return 'good';
  if (hours >= norm / 2) return 'progress';
  return 'behind';
}

/**
 * Mokiniai surikiuoti taip, kad mažiausiai valandų turintys būtų viršuje.
 * Kai valandų po lygiai, paliekama pradinė tvarka. Pradinis sąrašas nekeičiamas.
 */
export function sortBehindFirst(students) {
  return students
    .map((student, index) => ({ student, index }))
    .sort((a, b) => a.student.hours - b.student.hours || a.index - b.index)
    .map(({ student }) => student);
}

/** Kiek procentų normos surinkta (ne daugiau nei 100). */
export function hoursPercent(hours, norm) {
  return Math.min(100, Math.round((hours / norm) * 100));
}

// Būsenos, kurią reikia išlaikyti, kai puslapis perpiešiamas pakeitus kalbą.
const classDemo = { played: false, sorted: false };

/** Viena mokinio eilutė: vardas, juosta, valandos ir būsena. */
function studentRow(student, norm, lang) {
  const status = hoursStatus(student.hours, norm);
  const percent = hoursPercent(student.hours, norm);
  const row = el('li', `hd-student s-class-${status}`);
  row.dataset.name = student.name;
  row.dataset.hours = String(student.hours);
  row.style.setProperty('--target', `${percent}%`);

  row.append(el('strong', 'hd-student-name', student.name));

  const bar = el('div', 'p-bar');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', String(norm));
  bar.setAttribute('aria-valuenow', String(student.hours));
  bar.setAttribute('aria-label', `${student.name}: ${t('heroDemo.hoursLabel', lang)}`);
  bar.append(el('span'));
  row.append(bar);

  const hours = el('span', 'hd-hours');
  const count = el('strong', 'hd-count', String(student.hours));
  hours.append(count, ` / ${norm} ${t('heroDemo.hoursShort', lang)}`);
  row.append(hours);

  row.append(el('span', `p-badge p-badge-${status}`, t(`heroDemo.status.${status}`, lang)));
  return row;
}

/** Sudeda eilutes į sąrašą nurodyta tvarka. */
function placeRows(list, sorted) {
  const { students } = sampleClassHours;
  const order = sorted ? sortBehindFirst(students) : students;
  for (const student of order) {
    list.append(list.querySelector(`[data-name="${CSS.escape(student.name)}"]`));
  }
}

/**
 * Perrikiuoja eilutes su sklandžiu judesiu (FLIP: įsimename, kur eilutės buvo,
 * perdedame jas į naują vietą ir leidžiame „nuvažiuoti“ iš senos vietos į naują).
 */
function reorderRows(list, sorted) {
  const rows = [...list.children];
  const before = new Map(rows.map((row) => [row, row.getBoundingClientRect().top]));
  placeRows(list, sorted);
  if (prefersReducedMotion()) return;
  for (const row of rows) {
    const shift = before.get(row) - row.getBoundingClientRect().top;
    if (!shift) continue;
    row.animate([{ transform: `translateY(${shift}px)` }, { transform: 'translateY(0)' }], {
      duration: 900,
      easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
    });
  }
}

/** Skaičiai nuo 0 iki tikrosios reikšmės, kol prisipildo juostos. */
function countUp(list) {
  const start = performance.now();
  const counts = [...list.querySelectorAll('.hd-count')];
  const step = (now) => {
    counts.forEach((count, index) => {
      const target = Number(count.closest('.hd-student').dataset.hours);
      const progress = Math.min(Math.max((now - start - index * 150) / 1400, 0), 1);
      const eased = 1 - (1 - progress) ** 3;
      count.textContent = String(Math.round(target * eased));
    });
    if (now - start < 1400 + counts.length * 150) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Piešia mokinių valandų pavyzdį į `container`. */
export function renderClassDemo(container, lang) {
  if (!container) return;
  const { className, norm, students } = sampleClassHours;
  const panel = el('div', 'p-panel hd-panel');

  const head = el('div', 'hd-head');
  const titles = el('div');
  titles.append(
    el('p', 'h-eyebrow', `${className} ${t('heroDemo.class', lang)}`),
    el('h2', 'hd-title', t('heroDemo.classTitle', lang)),
  );
  const sortButton = el('button', 'h-btn h-btn-line h-btn-small hd-sort', t('heroDemo.sort', lang));
  sortButton.type = 'button';
  sortButton.setAttribute('aria-pressed', String(classDemo.sorted));
  head.append(titles, sortButton);

  const list = el('ul', 'hd-students');
  for (const student of students) list.append(studentRow(student, norm, lang));
  placeRows(list, classDemo.sorted);

  panel.append(head, list, demoNote(lang));
  container.replaceChildren(panel);

  sortButton.addEventListener('click', () => {
    classDemo.sorted = !classDemo.sorted;
    sortButton.setAttribute('aria-pressed', String(classDemo.sorted));
    reorderRows(list, classDemo.sorted);
  });

  // Animacija rodoma tik pirmą kartą ir tik tiems, kas nenori mažiau judesio.
  if (classDemo.played || prefersReducedMotion()) return;
  panel.classList.add('is-waiting');
  onFirstVisible(panel, () => {
    classDemo.played = true;
    panel.classList.replace('is-waiting', 'is-playing');
    countUp(list);
    // Kai juostos prisipildo, „paspaudžiame“ mygtuką ir atsiliekantys pakyla į viršų.
    setTimeout(() => {
      if (!panel.isConnected || classDemo.sorted) return;
      sortButton.click();
    }, 2800);
  });
}

// ---------- Organizacijoms: bilietas su antspaudu ----------

const ticketDemo = { played: false };
const SVG = 'http://www.w3.org/2000/svg';

/** SVG elementas su atributais. */
function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  return node;
}

/** Apvalus antspaudas „Valandos patvirtintos“ su varnele (tekstas eina ratu). */
function stamp(lang) {
  const root = svg('svg', { class: 'hd-stamp', viewBox: '0 0 200 200', 'aria-hidden': 'true' });
  const defs = svg('defs');
  defs.append(
    svg('path', {
      id: 'hd-stamp-ratas',
      d: 'M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0',
    }),
  );
  const text = svg('text', { class: 'hd-stamp-text' });
  const path = svg('textPath', {
    href: '#hd-stamp-ratas',
    textLength: 446,
    lengthAdjust: 'spacing',
  });
  path.textContent = t('heroDemo.stamp', lang);
  text.append(path);
  root.append(
    defs,
    svg('circle', { cx: 100, cy: 100, r: 96, class: 'hd-stamp-bg' }),
    svg('circle', { cx: 100, cy: 100, r: 88, class: 'hd-stamp-dash' }),
    text,
    svg('circle', { cx: 100, cy: 100, r: 44, class: 'hd-stamp-core' }),
    svg('path', { d: 'M80 101 l14 14 l27 -29', class: 'hd-stamp-check' }),
  );
  return root;
}

/** Skaičius su užrašu bilieto dešinėje dalyje (kupone). */
function stubNumber(value, label) {
  const item = el('p', 'hd-stub-item');
  item.append(el('span', 'hd-stub-number', String(value)), el('span', 'hd-stub-label', label));
  return item;
}

/** Piešia veiklos bilieto pavyzdį į `container`. */
export function renderTicketDemo(container, lang) {
  if (!container) return;
  const ticket = el('div', 'hd-ticket');

  const main = el('div', 'hd-ticket-main');
  const meta = el('ul', 'hd-meta');
  meta.append(
    el('li', '', t('heroDemo.ticketTime', lang)),
    el('li', '', t('heroDemo.ticketLength', lang)),
  );
  main.append(
    el('p', 'h-eyebrow', t('heroDemo.ticketEyebrow', lang)),
    el('h2', 'hd-ticket-title', t('heroDemo.ticketTitle', lang)),
    el('p', 'hd-ticket-org', t('heroDemo.ticketOrg', lang)),
    meta,
    demoNote(lang),
  );

  const stub = el('div', 'hd-ticket-stub');
  stub.append(
    stubNumber(sampleTicket.students, t('heroDemo.ticketStudents', lang)),
    stubNumber(sampleTicket.hours, t('heroDemo.ticketHours', lang)),
  );

  // Antspaudo tekstas ekrano skaitytuvui (pats piešinys paslėptas).
  const stampLabel = el('p', 'p-visually-hidden', t('heroDemo.stampLabel', lang));
  ticket.append(main, stub, stamp(lang), stampLabel);
  container.replaceChildren(ticket);

  if (ticketDemo.played || prefersReducedMotion()) return;
  ticket.classList.add('is-waiting');
  onFirstVisible(container, () => {
    ticketDemo.played = true;
    ticket.classList.replace('is-waiting', 'is-playing');
  });
}
