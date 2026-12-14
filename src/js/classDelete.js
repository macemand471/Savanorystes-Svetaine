// Mokyklos erdvė: klasės trynimas. Mygtukas „Ištrinti klasę“ pirmiausia paklausia „Ar tikrai?“
// (eilutė su „Taip, ištrinti“ ir „Ne“ po mygtuku), tik tada siunčia užklausą serveriui.
// Serveris (/api/mokykla/klase-trinti.php) pats tikrina, ar klasė priklauso šiai mokyklai
// arba jos patvirtintam mokytojui. Mokiniai lieka su paskyromis ir valandomis.
import { t } from './i18n.js';
import { el } from './layout.js';
import { postJson } from './auth.js';

/** Paprašo serverio ištrinti klasę. Grąžina, ar pavyko. */
export async function deleteSchoolClass(classId) {
  try {
    const { data } = await postJson('/api/mokykla/klase-trinti.php', { classId });
    return data.ok === true;
  } catch {
    return false;
  }
}

/** Mygtukas „Ištrinti klasę“. Paspaudus po juo atsiranda klausimas (askDeleteClass). */
export function deleteClassButton(klass, language, onDeleted) {
  const button = el('button', 'm-edit-class', t('sch.deleteClass', language));
  button.type = 'button';
  button.setAttribute('aria-label', `${t('sch.deleteClass', language)}: ${klass.name}`);
  button.addEventListener('click', () => askDeleteClass(button, klass, language, onDeleted));
  return button;
}

/**
 * Klausimas „Ištrinti klasę …?“ su „Taip, ištrinti“ ir „Ne“, įdedamas iškart po mygtuku.
 * onDeleted(ok) kviečiamas po atsakymo iš serverio.
 */
export function askDeleteClass(button, klass, language, onDeleted) {
  if (button.nextElementSibling?.classList.contains('t-remove-ask')) return; // jau klausiame
  const label = (key) => `${t(key, language)}: ${klass.name}`;
  const ask = el('div', 't-remove-ask sc-delete-ask');
  const yes = el('button', 'h-btn h-btn-small g-danger', t('sch.deleteClassYes', language));
  yes.type = 'button';
  yes.setAttribute('aria-label', label('sch.deleteClassYes'));
  yes.addEventListener(
    'click',
    async () => {
      yes.disabled = true;
      onDeleted(await deleteSchoolClass(klass.id));
    },
    { once: true },
  );
  const no = el('button', 'h-btn h-btn-line h-btn-small', t('tch.removeNo', language));
  no.type = 'button';
  no.setAttribute('aria-label', label('tch.removeNo'));
  no.addEventListener('click', () => {
    ask.remove();
    button.focus();
  });
  ask.append(
    el('p', 'g-row-ask', t('sch.deleteClassAsk', language).replace('{name}', klass.name)),
    yes,
    no,
  );
  button.after(ask);
  no.focus();
}
