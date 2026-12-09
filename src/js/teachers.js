// Mokytojų puslapis: klasės kodas (kopijuoti, spausdinti), „Sukurti klasę“ (veda į mokytojo erdvę),
// žingsniai, klasės suvestinė su skiltimis (mokiniai, laukia patvirtinimo, eksportas) ir DUK.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/teachers.css';
import { sampleClass } from '../data/sampleClass.js';
import { countText, t } from './i18n.js';
import { createClassHref, logOut } from './auth.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  openDialog,
  setupDialog,
  setupFaq,
  setupPage,
} from './layout.js';
import { setupAsk } from './ask.js';
import { setupPageMotion } from './motion.js';
import { formatDate } from './filter.js';
import { classToCsv, downloadCsv, progressPercent, studentStatus } from './progress.js';

const STEPS = 4;
const TABS = ['students', 'pending', 'export'];

// Puslapio būsena: kopija, kad galėtume keisti valandas ir sąrašus.
const klass = {
  ...sampleClass,
  school: { ...sampleClass.school },
  students: sampleClass.students.map((s) => ({ ...s })),
  pending: [...sampleClass.pending],
};
let activeTab = 'students';

const lang = () => document.documentElement.lang;
const hoursText = (n, language) =>
  `${n.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT')} ${t('teachers.hoursShort', language)}`;

// ---------- Klasės kodo kortelė ----------

function renderCodeCard(language) {
  const school = klass.school[language] ?? klass.school.lt;
  document.querySelector('[data-class-code]').textContent = klass.joinCode;
  document.querySelector('[data-class-meta]').textContent = `${klass.name} · ${school}`;
  document.querySelector('[data-student-count]').textContent = countText(
    klass.students.length,
    'teachers.students',
    language,
  );
  // Spausdinamas kvietimas
  document.querySelector('[data-print-title]').textContent =
    `${t('teachers.printTitle', language)} ${klass.name}`;
  document.querySelector('[data-print-code]').textContent = klass.joinCode;
}

async function copyCode() {
  const status = document.querySelector('[data-code-status]');
  try {
    await navigator.clipboard.writeText(klass.joinCode);
    flashStatus(status, t('teachers.copied', lang()));
  } catch {
    flashStatus(status, t('teachers.copyFailed', lang()), 6000);
  }
}

// ---------- Žingsniai ----------

function renderSteps(language) {
  const list = document.querySelector('[data-steps]');
  const items = [];
  for (let i = 1; i <= STEPS; i++) {
    const li = el('li', `t-step t-step-${i}`);
    const num = el('span', 't-step-num', String(i));
    num.setAttribute('aria-hidden', 'true');
    li.append(
      num,
      el('h3', '', t(`teachers.step${i}.title`, language)),
      el('p', '', t(`teachers.step${i}.text`, language)),
    );
    items.push(li);
  }
  list.replaceChildren(...items);
}

// ---------- Skiltys ----------

function selectTab(name, focus = false) {
  activeTab = name;
  for (const tab of TABS) {
    const button = document.getElementById(`tab-${tab}`);
    const selected = tab === name;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    document.getElementById(`panel-${tab}`).hidden = !selected;
    if (selected && focus) button.focus();
  }
}

function setupTabs() {
  for (const tab of TABS) {
    document.getElementById(`tab-${tab}`).addEventListener('click', () => selectTab(tab));
  }
  // Rodyklės kairėn ir dešinėn pereina tarp skilčių (kaip įprasta skirtukams).
  document.querySelector('[role=tablist]').addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (TABS.indexOf(activeTab) + step + TABS.length) % TABS.length;
    selectTab(TABS[next], true);
  });
  selectTab(activeTab);
}

// ---------- Mokinių lentelė ----------

function renderStudents(language) {
  const tbody = document.querySelector('[data-students]');
  document.querySelector('[data-class-name]').textContent = klass.name;
  document.querySelector('[data-class-year]').textContent =
    `${klass.schoolYear} · ${t('teachers.norm', language)}: ${hoursText(klass.requiredHours, language)}`;
  if (klass.students.length === 0) {
    const row = el('tr');
    const cell = el('td', 't-empty', t('teachers.noStudents', language));
    cell.colSpan = 3;
    row.append(cell);
    tbody.replaceChildren(row);
    return;
  }
  tbody.replaceChildren(
    ...klass.students.map((student) => {
      const percent = progressPercent(student.confirmedHours, klass.requiredHours);
      const status = studentStatus(student.confirmedHours, klass.requiredHours);
      const row = el('tr');

      const bar = el('div', 'p-bar');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(percent));
      bar.setAttribute('aria-label', student.name);
      const fill = el('span');
      fill.style.width = `${percent}%`;
      bar.append(fill);
      // Juosta ir skaičius – vidiniame bloke, kad langelis liktų tikru lentelės langeliu
      // (tada visų stulpelių apatinės linijos sutampa).
      const hours = el('td');
      const hoursInner = el('div', 't-hours');
      hours.append(hoursInner);
      const amount = `${student.confirmedHours.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT')} / ${hoursText(klass.requiredHours, language)}`;
      hoursInner.append(bar, el('span', '', amount));

      const state = el('td');
      state.append(
        el('span', `p-badge p-badge-${status}`, t(`teachers.status.${status}`, language)),
      );

      row.append(el('th', '', student.name), hours, state);
      row.firstChild.scope = 'row';
      return row;
    }),
  );
}

// ---------- Laukia patvirtinimo ----------

function decide(item, confirmed) {
  const language = lang();
  const student = klass.students.find((s) => s.id === item.studentId);
  klass.pending = klass.pending.filter((p) => p !== item);
  if (confirmed) student.confirmedHours += item.hours;
  const label = confirmed
    ? `${t('teachers.confirmed', language)}: ${student.name} +${hoursText(item.hours, language)}`
    : `${t('teachers.rejected', language)}: ${student.name}`;
  flashStatus(document.querySelector('[data-class-status]'), label);
  renderStudents(language);
  renderPending(language);
  renderCodeCard(language);
  // Fokusą perkeliame į kitą eilutę, kad klaviatūros naudotojas nepasimestų.
  const next =
    document.querySelector('[data-pending] button') ?? document.getElementById('tab-pending');
  next.focus();
}

function renderPending(language) {
  const list = document.querySelector('[data-pending]');
  const count = document.querySelector('[data-pending-count]');
  count.textContent = String(klass.pending.length);
  count.hidden = klass.pending.length === 0;

  if (klass.pending.length === 0) {
    list.replaceChildren(el('li', 't-pending-empty', t('teachers.pendingEmpty', language)));
    return;
  }
  list.replaceChildren(
    ...klass.pending.map((item) => {
      const student = klass.students.find((s) => s.id === item.studentId);
      const row = el('li', 't-pending-row');
      const who = el('div', 't-pending-who');
      who.append(
        el('strong', '', student.name),
        el('span', '', `${item.activity[language]} · ${formatDate(item.date, language)}`),
      );
      const hours = el('span', 't-pending-hours', `+${hoursText(item.hours, language)}`);
      const actions = el('div', 'p-actions');
      const yes = el('button', 'h-btn h-btn-green h-btn-small', t('teachers.confirm', language));
      yes.type = 'button';
      yes.setAttribute('aria-label', `${t('teachers.confirm', language)}: ${student.name}`);
      yes.addEventListener('click', () => decide(item, true), { once: true });
      const no = el('button', 'h-btn h-btn-line h-btn-small', t('teachers.reject', language));
      no.type = 'button';
      no.setAttribute('aria-label', `${t('teachers.reject', language)}: ${student.name}`);
      no.addEventListener('click', () => decide(item, false), { once: true });
      actions.append(yes, no);
      row.append(who, hours, actions);
      return row;
    }),
  );
}

// ---------- Eksportas ----------

function exportHeaders(language) {
  return [
    t('teachers.student', language),
    t('teachers.exportClass', language),
    t('teachers.hours', language),
    t('teachers.norm', language),
    t('teachers.exportProgress', language),
  ];
}

function renderExport(language) {
  document
    .querySelector('[data-columns]')
    .replaceChildren(...exportHeaders(language).map((name) => el('li', '', name)));
}

function downloadClass() {
  const language = lang();
  downloadCsv(`voluntis-${klass.name}.csv`, classToCsv(klass, exportHeaders(language)));
  flashStatus(document.querySelector('[data-class-status]'), t('teachers.downloaded', language));
}

// ---------- „Sukurti klasę“ ----------

// Klasę kuria tik prisijungęs mokytojas savo erdvėje (žr. createClassHref faile auth.js).
// Neprisijungusį mygtukas veda prisijungti. Prisijungusiam kitos rolės vartotojui
// (pvz. organizacijai) vietoj prisijungimo formos parodome paaiškinimą.
async function setupCreateClassLinks() {
  const user = await getCurrentUser();
  const links = document.querySelectorAll('[data-create-class]');
  for (const link of links) link.href = createClassHref(user);
  if (!user || user.role === 'teacher') return;

  const dialog = document.getElementById('tik-mokytojams');
  setupDialog(dialog);
  for (const link of links) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog(dialog);
    });
  }
  // Nauja paskyra kuriama atsijungus, kitaip registracija liktų prisijungus kaip organizacija.
  const register = dialog.querySelector('[data-register-teacher]');
  register.addEventListener('click', async () => {
    register.disabled = true;
    await logOut();
    globalThis.location.assign('/registracija?role=teacher');
  });
}

// ---------- Viskas kartu ----------

const renderFaq = setupFaq(document.querySelector('[data-faq]'), 'teachers.faq', 4, {
  ask: { labelKey: 'ask.title', onClick: setupAsk({ formal: true }) },
});

function render(language) {
  document.title = t('teachers.pageTitle', language);
  renderCodeCard(language);
  renderSteps(language);
  renderStudents(language);
  renderPending(language);
  renderExport(language);
  renderFaq(language);
}

document.querySelector('[data-copy]').addEventListener('click', copyCode);
document.querySelector('[data-print]').addEventListener('click', () => window.print());
document.querySelector('[data-export]').addEventListener('click', downloadClass);
setupTabs();
setupCreateClassLinks();
setupPage({ page: 'mokytojams', render });
setupPageMotion();
