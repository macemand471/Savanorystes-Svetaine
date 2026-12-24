// Veiklos dalyvių eilutės ir valandų tvirtinimas: „Patvirtinti“, „Atmesti“, „Atšaukti“, „Patvirtinti visus“
// ir tvirtinimo taisyklių langas. Naudoja du puslapiai: „Patvirtinti valandas“ (organizationHours.js)
// ir vienos veiklos puslapis (organizationActivity.js). Abiejų HTML turi langą #taisykles.
import { t } from './i18n.js';
import { el, flashStatus, icon, openDialog, setupDialog } from './layout.js';
import { formatDate } from './filter.js';
import { shortMonth } from './ticket.js';
import {
  acceptRules,
  activityProgress,
  applyDecision,
  decisionTime,
  sendHoursAction,
} from './orgHours.js';

const lang = () => document.documentElement.lang;

/** Skaičius su kableliu lietuviškai: 2,5. */
export function numberText(value, language) {
  return value.toLocaleString(language === 'en' ? 'en-GB' : 'lt-LT');
}

/** Spalvota data kortelės kairėje (kaip veiklų bilietuose). */
export function dateBlock(activity, language, className = '') {
  const block = el('div', `vh-date ${className} v-cat-${activity.category}`);
  block.setAttribute('aria-hidden', 'true');
  block.append(
    el('span', 'vh-day', String(Number(activity.date.slice(8, 10)))),
    el('span', 'vh-month', shortMonth(activity.date, language)),
  );
  return block;
}

/** Pirmos vardo ir pavardės raidės apskritime, pvz. „UP“. */
function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toLocaleUpperCase();
}

/** Mažas mygtukas su dalyvio vardu ekrano skaitytuvui („Patvirtinti: Ugnė P.“). */
function personButton(className, key, person, onClick, language) {
  const button = el('button', className, t(key, language));
  button.type = 'button';
  button.setAttribute('aria-label', `${t(key, language)}: ${person.name}`);
  button.addEventListener('click', () => onClick(button));
  return button;
}

/** Eilutė po vardu: „Patvirtino Vida Valandaitė, 2026 m. gruodžio 23 d., 14:41“. */
function decisionNote(person, language) {
  const { date, time } = decisionTime(person.decision.at);
  const key = person.status === 'confirmed' ? 'hours.confirmedBy' : 'hours.rejectedBy';
  return `${t(key, language)} ${person.decision.by}, ${formatDate(date, language)}, ${time}`;
}

/**
 * Paruošia dalyvių sąrašą su tvirtinimu.
 * canDecide() – ar dabar galima tvirtinti (organizacija patvirtinta ir veikla jau įvyko);
 * getActivities() / setActivities(next) – puslapio veiklos; setActivities puslapį ir perpiešia;
 * waitingKey – žyma, kai tvirtinti dar negalima; list, status, error – puslapio elementai.
 */
export function setupPeople({
  canDecide,
  getActivities,
  setActivities,
  waitingKey = 'hours.waiting',
  list,
  status: statusNode,
  error: errorNode,
}) {
  // Kuris dalyvis ką tik pakeistas – jo eilutei parodome trumpą animaciją.
  let justChanged = null;
  // Ar prieš patvirtinant dar reikia sutikti su taisyklėmis ir ką daryti sutikus (paspaustas patvirtinimas).
  let needsRules = false;
  let afterRules = null;

  // ---------- Dalyviai ----------

  /** Dešinė eilutės pusė: mygtukai arba žyma, kas nuspręsta. */
  function personActions(person, language) {
    const actions = el('div', 'o-person-actions');
    const decide = (status) => (button) => changePerson(person, status, button);
    if (person.status === 'registered') {
      if (!canDecide()) {
        actions.append(el('span', 'p-badge p-badge-pending', t(waitingKey, language)));
        return actions;
      }
      actions.append(
        personButton(
          'h-btn h-btn-green h-btn-small',
          'orgs.confirm',
          person,
          decide('confirmed'),
          language,
        ),
        personButton(
          'h-btn h-btn-line h-btn-small',
          'orgs.reject',
          person,
          decide('rejected'),
          language,
        ),
      );
      return actions;
    }
    const confirmed = person.status === 'confirmed';
    const badge = el('span', `p-badge p-badge-${person.status} vh-stamp`);
    badge.append(
      icon(confirmed ? 'check' : 'cross', 'h-icon'),
      t(confirmed ? 'orgs.confirmed' : 'orgs.rejected', language),
    );
    actions.append(badge);
    if (canDecide()) {
      actions.append(personButton('o-undo', 'orgs.undo', person, decide('registered'), language));
    }
    return actions;
  }

  function personRow(person, activity, language) {
    const row = el('li', `o-person vh-person is-${person.status}`);
    if (justChanged === person.id) row.classList.add('is-changed');

    const avatar = el('span', 'vh-avatar', initials(person.name));
    avatar.setAttribute('aria-hidden', 'true');
    const who = el('div', 'o-person-who');
    who.append(el('strong', '', person.name));
    // Klasę atsiunčia tik vienos veiklos puslapio API.
    if (person.grade) {
      who.append(el('span', '', t('vol.grade', language).replace('{n}', String(person.grade))));
    }
    if (person.status !== 'registered' && person.decision) {
      who.append(el('span', '', decisionNote(person, language)));
    }

    const hours = el(
      'span',
      'o-person-hours',
      `${numberText(activity.hours, language)} ${t('orgs.hoursUnit', language).toLocaleUpperCase()}`,
    );
    row.append(avatar, who, hours, personActions(person, language));
    return row;
  }

  /** Priminimas virš dalyvių: ką organizacija patvirtina, ir nuoroda į taisykles. */
  function rulesReminder(language) {
    const box = el('div', 'vh-remind');
    const link = el('button', 'vh-remind-link', t('rules.link', language));
    link.type = 'button';
    link.addEventListener('click', () => showRules());
    const text = el('p', '', `${t('rules.reminder', language)} `);
    text.append(link);
    box.append(icon('info'), text);
    return box;
  }

  /** Priminimas ir „Patvirtinti visus“ (kol kas nors laukia) bei dalyvių sąrašas. Grąžina elementus. */
  function renderPeople(activity, language) {
    const nodes = [];
    if (canDecide() && activityProgress(activity).waiting > 0) {
      const bar = el('div', 'vh-toolbar');
      const all = el('button', 'h-btn h-btn-dark h-btn-small', t('orgs.confirmAll', language));
      all.type = 'button';
      all.setAttribute('aria-label', `${t('orgs.confirmAll', language)}: ${activity.title}`);
      all.addEventListener('click', () => confirmAll(activity, all));
      bar.append(el('p', 'p-small', t('hours.confirmAllHint', language)), all);
      nodes.push(rulesReminder(language), bar);
    }
    const people = el('ul', 'o-people');
    people.append(...activity.participants.map((person) => personRow(person, activity, language)));
    nodes.push(people);
    return nodes;
  }

  // ---------- Taisyklės ----------

  const rulesDialog = document.querySelector('#taisykles');
  const rulesForm = rulesDialog.querySelector('[data-rules]');
  const rulesError = rulesDialog.querySelector('[data-rules-error]');

  function renderRules(language) {
    const rules = ['rules.1', 'rules.2', 'rules.3', 'rules.4'].map((key) => {
      const item = el('li');
      item.append(icon('check'), el('span', '', t(key, language)));
      return item;
    });
    rulesDialog.querySelector('[data-rules-list]').replaceChildren(...rules);
    rulesDialog.querySelector('[data-rules-submit]').textContent = t(
      afterRules ? 'rules.acceptAndConfirm' : 'rules.accept',
      language,
    );
  }

  /** Atidaro taisykles. next – patvirtinimas, kurį atliksime, kai organizacija sutiks. */
  function showRules(next = null) {
    afterRules = next;
    rulesForm.reset();
    rulesError.textContent = '';
    // Jau sutikus taisykles galima tik perskaityti.
    rulesDialog.querySelector('[data-rules-accept]').hidden = !needsRules;
    rulesDialog.querySelector('[data-rules-lead]').hidden = !needsRules;
    renderRules(lang());
    if (!rulesDialog.open) openDialog(rulesDialog);
  }

  rulesForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = rulesDialog.querySelector('[data-rules-submit]');
    if (submit.disabled || !needsRules) return;
    if (!rulesForm.elements.accept.checked) {
      rulesError.textContent = t('rules.errorAgree', lang());
      rulesForm.elements.accept.focus();
      return;
    }
    rulesError.textContent = '';
    submit.disabled = true;
    const accepted = await acceptRules();
    submit.disabled = false;
    if (!accepted) {
      rulesError.textContent = t('org.actionFailed', lang());
      return;
    }
    needsRules = false;
    // Jei laukiant atsakymo langas uždarytas („Dar ne“), valandų nebetvirtiname.
    const next = rulesDialog.open ? afterRules : null;
    rulesDialog.close();
    next?.();
  });

  // ---------- Veiksmai ----------

  function showError() {
    flashStatus(errorNode, t('org.actionFailed', lang()), 8000);
  }

  /** Patvirtina, atmeta arba grąžina į „laukia“ vieną dalyvį. */
  async function changePerson(person, status, button) {
    if (button.disabled) return;
    if (status === 'confirmed' && needsRules) {
      showRules(() => changePerson(person, status, button));
      return;
    }
    button.disabled = true;
    const action = { confirmed: 'confirm', rejected: 'reject', registered: 'undo' }[status];
    try {
      const { status: code, data } = await sendHoursAction(action, { id: person.id });
      if (code !== 200) throw new Error(String(code));
      justChanged = person.id;
      setActivities(applyDecision(getActivities(), person.id, status, data.decision));
      // Fokusas lieka toje pačioje eilutėje (ant „Atšaukti“ arba „Patvirtinti“).
      list.querySelector('.vh-person.is-changed button')?.focus({ preventScroll: true });
      announce(status, person.name);
    } catch {
      button.disabled = false;
      showError();
    }
  }

  async function confirmAll(activity, button) {
    if (button.disabled) return;
    if (needsRules) {
      showRules(() => confirmAll(activity, button));
      return;
    }
    button.disabled = true;
    try {
      const { status, data } = await sendHoursAction('confirmAll', { activityId: activity.id });
      if (status !== 200) throw new Error(String(status));
      let next = getActivities();
      for (const person of activity.participants) {
        if (person.status === 'registered') {
          next = applyDecision(next, person.id, 'confirmed', data.decision);
        }
      }
      justChanged = null;
      setActivities(next);
      list.classList.add('is-cascade');
      setTimeout(() => list.classList.remove('is-cascade'), 900);
      announce('all', activity.title);
    } catch {
      button.disabled = false;
      showError();
    }
  }

  /** Pranešimas ekrano skaitytuvui ir akims: „Patvirtinta: Ugnė Petrauskaitė“. */
  function announce(kind, name) {
    const key = {
      confirmed: 'hours.didConfirm',
      rejected: 'hours.didReject',
      registered: 'hours.didUndo',
      all: 'hours.didConfirmAll',
    }[kind];
    flashStatus(statusNode, `${t(key, lang())}: ${name}`, 6000);
  }

  setupDialog(rulesDialog);
  return {
    renderPeople,
    renderRules,
    setNeedsRules: (value) => {
      needsRules = value;
    },
  };
}
