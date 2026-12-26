// Klasių sąrašas 5–12 (registracija ir mokinio profilis).
import { t } from './i18n.js';
import { el } from './layout.js';
import { STUDENT_GRADES } from './validate.js';

/** Įrašo klases į <select>. Kviečiama ir pakeitus kalbą, todėl pasirinkta klasė išlieka. */
export function renderGrades(select, lang) {
  const value = select.value;
  const empty = el('option', '', t('register.gradeChoose', lang));
  empty.value = '';
  select.replaceChildren(
    empty,
    ...STUDENT_GRADES.map((grade) => {
      const option = el('option', '', t('register.gradeN', lang).replace('{n}', String(grade)));
      option.value = String(grade);
      return option;
    }),
  );
  select.value = value;
}
