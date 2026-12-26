// Mokinio profilis (mokinys/index.html): vardas, surinktos valandos ir veiklų sąrašas.
// Puslapį mato tik prisijungęs mokinys (žr. guardStudentArea faile layout.js).
// Veiklos ir valandos – tikros, iš /api/mokinys/veiklos.php. Privalomas valandų skaičius – klasės
// norma (mokytojas ją nustato); kol mokinys ne klasėje – numatyta (src/data/sampleStudent.js). Jaunesniam nei 14 m., kol tėvai nedavė sutikimo,
// rodome skiltį, kur galima dar kartą išsiųsti laišką tėvams.
// Skiltis „Mano klasė“: prisijungimas prie mokytojo klasės su kodu ir mokytojo sukurtos veiklos.
import '../styles/base.css';
import '../styles/pages.css';
import '../styles/register.css'; // slaptažodžio laukas
import '../styles/organization.css';
import '../styles/student.css';
import { sampleStudent } from '../data/sampleStudent.js';
import { getLang, t } from './i18n.js';
import { askToLogin, postJson } from './auth.js';
import {
  changeSignup,
  fetchMyActivities,
  hoursFromActivities,
  requiredHoursFor,
} from './studentSignup.js';
import {
  el,
  flashStatus,
  getCurrentUser,
  openDialog,
  setupDialog,
  setupPage,
  showFormErrors,
} from './layout.js';
import { validateEmailOnly } from './validate.js';
import { formatDate } from './filter.js';
import { progressPercent } from './progress.js';
import {
  countUp,
  prefersReducedMotion,
  replayCardOnReturn,
  setupPageMotion,
  setupReveal,
} from './motion.js';
import { renderAccount, setupAccount } from './studentAccount.js';
import { announcementsFor, fetchAnnouncements } from './classAnnouncements.js';
import {
  checkCode,
  codeFromUrl,
  fetchMyClass,
  joinClass,
  changeSchoolSignup,
  fetchClassActivities,
} from './studentClass.js';

/** Skaičius su kableliu lietuviškai (2,5) ir tašku angliškai (2.5). */
function formatHours(n, lang) {
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'lt-LT').format(n);
}

// Mokinio klasė iš serverio: { id, name, description, teacher } arba null (dar neprisijungė).
let myClass = null;
const joinedClass = () => myClass;
// Klasė, į kurią mokinys prašėsi, bet mokytojas dar nepriėmė: { id, name, teacher } arba null.
let myRequest = null;

// Mokinio veiklos iš serverio (null – dar kraunama arba nepavyko gauti).
let myActivities = null;
// Ar veiklų gauti nepavyko: tada rodome klaidą, o ne „0 valandų“.
let activitiesFailed = false;
// Būsimos mokytojo veiklos mokinio klasei (iš serverio).
let classActivities = [];
// Mokytojo skelbimai mokinio klasei (iš serverio, migracija 014).
let classNews = [];

/** Po vardu: klasė ir mokykla (iš registracijos), arba mokytojo klasė, jei prie jos prisijungta. */
function renderName(user, lang) {
  const name = user ? `${user.firstName} ${user.lastName}` : '';
  document.querySelector('[data-student-name]').textContent = name;
  const grade = user?.grade ? t('register.gradeN', lang).replace('{n}', String(user.grade)) : '';
  const className = joinedClass()?.name ?? grade;
  document.querySelector('[data-student-meta]').textContent = [className, user?.schoolName]
    .filter(Boolean)
    .join(' · ');
}

function renderHours(lang) {
  const requiredHours = requiredHoursFor(joinedClass(), sampleStudent.requiredHours);
  const { confirmed, pending } = hoursFromActivities(myActivities);
  const percent = progressPercent(confirmed, requiredHours);

  // Nežinomas skaičius – brūkšnys, kad mokinys nepagalvotų, jog valandos dingo.
  const shown = (hours) => (activitiesFailed ? '–' : formatHours(hours, lang));

  document.querySelector('[data-hours-confirmed]').textContent = shown(confirmed);
  document.querySelector('[data-hours-of]').textContent = t('student.ofRequired', lang).replace(
    '{n}',
    formatHours(requiredHours, lang),
  );

  const bar = document.querySelector('[data-hours-bar]');
  bar.setAttribute('aria-valuenow', String(percent));
  bar.setAttribute('aria-label', t('student.progressLabel', lang));
  bar.querySelector('span').style.width = `${percent}%`;

  const left = Math.max(0, requiredHours - confirmed);
  let status = t('student.left', lang).replace('{n}', formatHours(left, lang));
  if (left === 0) status = t('student.done', lang);
  if (activitiesFailed) status = t('student.hoursFailed', lang);
  document.querySelector('[data-hours-status]').textContent = status;

  document.querySelector('[data-stat-confirmed]').textContent = shown(confirmed);
  document.querySelector('[data-stat-pending]').textContent = shown(pending);
  document.querySelector('[data-stat-required]').textContent = formatHours(requiredHours, lang);
}

/**
 * Veiklos būsena ženkleliui: būsima (užsirašei), laukia patvirtinimo, patvirtinta, atmesta
 * arba atšaukta (organizacija atšaukė veiklą).
 */
export function activityBadge(item) {
  if (item.status === 'confirmed' || item.status === 'rejected') return item.status;
  if (item.cancelled) return 'cancelled';
  return item.upcoming ? 'upcoming' : 'pending';
}

/** Veiklų sąrašas: naujausios viršuje. Būsimų veiklų galima atsisakyti. */
function renderActivities(lang) {
  const list = document.querySelector('[data-student-list]');
  if (myActivities === null) {
    const text = activitiesFailed
      ? `${t('acts.loadFailed', lang)}. ${t('acts.loadFailedText', lang)}`
      : t('acts.loading', lang);
    list.replaceChildren(el('li', 's-empty', text));
    return;
  }
  if (myActivities.length === 0) {
    list.replaceChildren(el('li', 's-empty', t('student.empty', lang)));
    return;
  }
  list.replaceChildren(
    ...myActivities.map((item) => {
      const row = el('li', 's-row');
      const main = el('div', 's-row-main');
      // Mokyklos veiklą sukūrė mokytojas, ne organizacija.
      const who = item.source === 'school' ? t('join.badge', lang) : item.organization;
      main.append(el('p', 's-row-title', item.title), el('p', 'p-small', who));
      const badgeKind = activityBadge(item);
      if (badgeKind === 'upcoming') main.append(cancelButton(item, lang));
      // Senos mokyklos veiklos gali būti be laiko – tada tik data.
      const when = [formatDate(item.date, lang), item.time].filter(Boolean).join(', ');
      const date = el('time', 's-row-date', when);
      date.dateTime = item.date;
      const hours = el(
        'p',
        's-row-hours',
        `${formatHours(item.hours, lang)} ${t('student.hours', lang)}`,
      );
      const badge = el(
        'span',
        `p-badge p-badge-${badgeKind}`,
        t(`student.status.${badgeKind}`, lang),
      );
      row.append(main, date, hours, badge);
      return row;
    }),
  );
}

/** „Atsisakyti“ prie būsimos veiklos. Po atsisakymo veikla dingsta iš sąrašo. */
function cancelButton(item, lang) {
  const button = el(
    'button',
    'h-btn h-btn-line h-btn-small s-row-cancel',
    t('signup.cancel', lang),
  );
  button.type = 'button';
  button.setAttribute('aria-label', `${t('signup.cancel', lang)}: ${item.title}`);
  button.addEventListener('click', async () => {
    button.disabled = true;
    const result =
      item.source === 'school'
        ? await changeSchoolSignup(item.id, 'cancel')
        : await changeSignup(item.id, 'cancel');
    const status = document.querySelector('[data-list-status]');
    const current = getLang();
    if (result.ok) {
      myActivities = myActivities.filter((a) => a !== item);
      if (item.source === 'school') await reloadClassActivities();
      render(current);
      flashStatus(status, t('signup.cancelled', current), 6000);
    } else {
      button.disabled = false;
      flashStatus(status, t(result.error, current), 8000);
    }
  });
  return button;
}

// ---------- Tėvų sutikimas ----------

/** Rodo skiltį „Laukiame tėvų sutikimo“, kol tėvai nepaspaudė „Sutinku“. */
function renderConsent() {
  const section = document.querySelector('[data-consent]');
  section.hidden = user?.consent !== 'pending';
  const input = section.querySelector('input[name=parentEmail]');
  if (!input.value && user?.parentEmail) input.value = user.parentEmail;
}

/** Dar kartą siunčia laišką tėvams (galima pataisyti jų el. paštą). */
function setupConsentForm() {
  const form = document.querySelector('[data-consent-form]');
  const status = document.querySelector('[data-consent-status]');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const lang = getLang();
    status.textContent = '';
    const parentEmail = form.elements.parentEmail.value.trim();
    const errors = validateEmailOnly({ email: parentEmail });
    if (showFormErrors(form, ['parentEmail'], { parentEmail: errors.email }, lang)) {
      form.elements.parentEmail.focus();
      return;
    }
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      const { data } = await postJson('/api/mokinys/tevu-laiskas.php', { parentEmail, lang });
      if (askToLogin(data, '/mokinys')) return;
      if (data.ok) status.textContent = t('studentConsent.sent', lang);
      else if (data.errors?.parentEmail) showFormErrors(form, ['parentEmail'], data.errors, lang);
      else
        status.textContent = t(
          data.error === 'consent.wait' ? 'studentConsent.wait' : 'signup.failed',
          lang,
        );
    } catch {
      status.textContent = t('signup.failed', lang);
    } finally {
      button.disabled = false;
    }
  });
}

// ---------- Mano klasė ----------

/** Viena mokytojo veikla: pavadinimas, data, valandos, likusios vietos ir „Užsirašyti“ / „Atsisakyti“. */
function classActivityRow(item, lang) {
  const row = el('li', 'g-row');
  // Senos mokyklos veiklos gali būti be laiko – tada rodome tik datą.
  const when = [formatDate(item.date, lang), item.time].filter(Boolean).join(', ');
  const main = el('div', 'g-row-main');
  main.append(
    el('p', 'g-row-title', item.title),
    el('p', 'p-small', `${when} · ${formatHours(item.hours, lang)} ${t('student.hours', lang)}`),
  );
  const spots = el(
    'p',
    'g-row-spots',
    t('join.spotsLeft', lang).replace('{n}', String(item.spotsLeft)),
  );
  row.append(main, spots, classSignupControl(item, lang));
  return row;
}

/** Mygtukas prie mokyklos veiklos: užsirašyti, atsisakyti arba žymė „Vietų nebėra“. */
function classSignupControl(item, lang) {
  if (!item.registered && item.spotsLeft <= 0) {
    return el('span', 'p-badge p-badge-rejected', t('signup.noSpots', lang));
  }
  const action = item.registered ? 'cancel' : 'register';
  const className = item.registered
    ? 'h-btn h-btn-line h-btn-small'
    : 'h-btn h-btn-green h-btn-small';
  const button = el('button', className, t(`signup.${action}`, lang));
  button.type = 'button';
  button.setAttribute('aria-label', `${t(`signup.${action}`, lang)}: ${item.title}`);
  button.addEventListener('click', async () => {
    button.disabled = true;
    const result = await changeSchoolSignup(item.id, action);
    const current = getLang();
    if (result.ok) {
      // Atnaujiname abu sąrašus: klasės veiklas (vietos) ir „Mano veiklos“ (valandos).
      await Promise.all([reloadClassActivities(), reloadMyActivities()]);
      render(current);
    } else {
      button.disabled = false;
    }
    const message = result.ok
      ? t(action === 'register' ? 'signup.done' : 'signup.cancelled', current)
      : t(result.error, current);
    flashStatus(document.querySelector('[data-join-status]'), message, 8000);
  });
  return button;
}

async function reloadClassActivities() {
  classActivities = await fetchClassActivities();
}

/** Mokytojo skelbimai mokinio klasei. Jei nepavyko gauti – lieka tuščias sąrašas. */
async function reloadClassNews() {
  classNews = (await fetchAnnouncements('/api/mokinys/skelbimai.php')) ?? [];
}

async function reloadMyActivities() {
  myActivities = (await fetchMyActivities()) ?? myActivities;
  activitiesFailed = myActivities === null;
}

/** Klasės aprašymas ir mokytojo skelbimai (naujausi viršuje). Be klasės – nieko. */
function renderClassNews(klass, lang) {
  document.querySelector('[data-class-desc]').textContent = klass?.description ?? '';
  const items = klass ? announcementsFor(klass.id, classNews) : [];
  document.querySelector('[data-class-news]').hidden = items.length === 0;
  document.querySelector('[data-class-news-list]').replaceChildren(
    ...items.map((item) => {
      const row = el('li', 's-news-item');
      const date = el('time', 'p-small', formatDate(item.date, lang));
      date.dateTime = item.date;
      row.append(date, el('p', 's-news-text', item.text));
      return row;
    }),
  );
}

function renderClass(lang) {
  const klass = joinedClass();
  const title = document.querySelector('[data-class-title]');
  const text = document.querySelector('[data-class-text]');
  const list = document.querySelector('[data-class-activities]');
  // Neprisijungusiam – mygtukas viršuje „Prisijungti prie klasės“, prisijungusiam
  // (ar jau išsiuntusiam prašymą) – „Keisti klasę“.
  const hasClassOrRequest = Boolean(klass || myRequest);
  document.querySelector('[data-class-change]').hidden = !hasClassOrRequest;
  document.querySelector('[data-join-button]').hidden = hasClassOrRequest;
  renderClassNews(klass, lang);
  renderRequest(lang);

  if (!klass) {
    title.textContent = t('join.noClassTitle', lang);
    // Jei prašymas jau išsiųstas, „Prisijungti prie klasės“ mygtuko nebėra – apie prašymą
    // pasakoja pranešimas žemiau (renderRequest), todėl šio teksto nerodome.
    text.textContent = myRequest ? '' : t('join.noClassText', lang);
    list.replaceChildren();
    return;
  }
  title.textContent = t('join.classTitle', lang).replace('{name}', klass.name);
  const teacher = t('join.teacher', lang).replace('{name}', klass.teacher ?? '');
  text.textContent = `${teacher}. ${t('join.classText', lang)}`;
  const items = classActivities;
  list.replaceChildren(
    ...(items.length === 0
      ? [el('li', 'g-empty', t('join.empty', lang))]
      : items.map((item) => classActivityRow(item, lang))),
  );
}

/** Pranešimas apie laukiantį prašymą: kuriai klasei išsiųstas ir kad laukiama mokytojo. */
function renderRequest(lang) {
  const note = document.querySelector('[data-class-request]');
  note.hidden = !myRequest;
  if (!myRequest) return;
  note.textContent = t('join.requestText', lang)
    .replace('{name}', myRequest.name)
    .replace('{teacher}', myRequest.teacher ?? '');
}

/** Langas „Prisijunk prie klasės“: patikrina kodą, prijungia prie klasės ir parodo jos veiklas. */
function setupJoinDialog() {
  const dialog = document.getElementById('prisijungti-klase');
  const form = dialog.querySelector('[data-join-form]');
  const submit = form.querySelector('[type="submit"]');
  setupDialog(dialog);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return; // dvigubas paspaudimas
    const lang = document.documentElement.lang;
    const checked = checkCode(form.elements.code.value);
    const result = checked.error ? checked : await sendCode(checked.code, submit);
    if (showFormErrors(form, ['code'], result.error ? { code: result.error } : {}, lang)) {
      form.elements.code.focus();
      return;
    }
    myClass = result.klass;
    myRequest = result.request;
    await Promise.all([reloadClassActivities(), reloadClassNews()]); // naujos klasės veiklos ir skelbimai
    form.reset();
    dialog.close();
    // Kodas iš QR nuorodos jau panaudotas – nuimame jį nuo adreso, kad langas neatsidarytų vėl.
    globalThis.history.replaceState(null, '', globalThis.location.pathname);
    render(lang);
    // Dažniausiai mokytojas dar turi priimti prašymą; be to – mokinys jau klasėje.
    const message = myRequest
      ? t('join.requested', lang).replace('{name}', myRequest.name)
      : t('join.joined', lang).replace('{name}', myClass?.name ?? '');
    flashStatus(document.querySelector('[data-join-status]'), message, 8000);
    document.getElementById('mano-klase').scrollIntoView({ block: 'start' });
  });

  // Atėjus per QR kodą (/mokinys?kodas=K7B4QX) langas atsidaro su jau įrašytu kodu.
  const code = codeFromUrl();
  if (code) {
    form.elements.code.value = code;
    // Kol el. paštas nepatvirtintas, prisijungti prie klasės negalima, todėl lango neatidarome.
    getCurrentUser().then((current) => {
      if (!current?.emailBlocked) openDialog(dialog);
    });
  }
}

/** Siunčia kodą serveriui; kol laukiame atsakymo, mygtukas išjungtas. */
async function sendCode(code, submit) {
  submit.disabled = true;
  try {
    return await joinClass(code);
  } finally {
    submit.disabled = false;
  }
}

let user = null;

function render(lang) {
  document.title = t('student.pageTitle', lang);
  renderName(user, lang);
  renderConsent();
  renderHours(lang);
  renderClass(lang);
  renderActivities(lang);
  renderAccount(user, Boolean(joinedClass()), lang);
}

setupJoinDialog();
setupConsentForm();
setupAccount({
  getUser: () => user,
  onSaved: (changes) => {
    Object.assign(user, changes);
    render(getLang());
  },
});

setupPage({ page: 'profilis', render });
getCurrentUser().then((current) => {
  user = current;
  render(getLang());
});
fetchMyClass().then(async ({ klass, request }) => {
  myClass = klass;
  myRequest = request;
  if (klass) await Promise.all([reloadClassActivities(), reloadClassNews()]);
  render(getLang());
});
const activitiesLoaded = reloadMyActivities().then(() => {
  render(getLang());
});

// Animacijas paleidžiame, kai jau aišku, kas prisijungęs (turinys nebepaslėptas),
// ir kai valandos įkeltos, kad skaičiai „suskaičiuotų“ iki tikros reikšmės.
Promise.all([getCurrentUser(), activitiesLoaded]).then(startMotion);

/** Tos pačios animacijos kaip pagrindiniame puslapyje: pasikartoja, kai grįžti slinkdamas. */
function startMotion() {
  if (prefersReducedMotion()) return;
  // Tamsi kortelė: skaičiai suskaičiuoja nuo nulio, juosta prisipildo.
  setupPageMotion();
  countUp(document.querySelector('[data-hours-confirmed]'), { delay: 450 });
  replayCardOnReturn(document.querySelector('.s-hours'), '[data-hours-confirmed], .p-stats dd');
  // Skiltys po viršumi ir veiklų eilutės iškyla, kai nuslenki iki jų.
  setupReveal(
    [
      { selector: '.s-class-section > .p-panel, .s-list-section > .p-panel' },
      { selector: '.s-row', stagger: true },
    ],
    document,
    { repeat: true },
  );
}
