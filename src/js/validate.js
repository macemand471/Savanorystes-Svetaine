// Formų patikrinimai. Kiekviena funkcija grąžina klaidas: { laukas: 'i18n raktas' }.
// Tuščias objektas reiškia, kad viskas gerai.

// Paprastas el. pašto patikrinimas: kažkas@kažkas.kažkas, be tarpų.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value = '') {
  return EMAIL_PATTERN.test(String(value).trim());
}

const text = (value) => String(value ?? '').trim();

/** Mokytojo pakvietimas (mokyklų puslapis). `taken` – jau pakviestų el. paštai. */
export function validateInvite({ email = '', classId = '' } = {}, taken = []) {
  const errors = {};
  if (!isEmail(email)) errors.email = 'form.errorEmail';
  else if (taken.includes(text(email).toLowerCase())) errors.email = 'schools.errorInvited';
  if (!classId) errors.classId = 'schools.errorClass';
  return errors;
}

/** Nauja klasė (mokytojų puslapis). */
export function validateNewClass({ className = '', school = '' } = {}) {
  const errors = {};
  const name = text(className);
  if (!name || name.length > 10) errors.className = 'teachers.errorClass';
  if (!text(school)) errors.school = 'teachers.errorSchool';
  return errors;
}

export const ACTIVITY_LIMITS = { maxSpots: 500, maxHours: 24, minDescription: 20 };

/** Naujos veiklos forma (organizacijų puslapis). `today` – ISO data, praeities datos netinka. */
export function validateActivity(values = {}, today = '2000-01-01') {
  const errors = {};
  const spots = parseNumber(values.spots);
  const hours = parseNumber(values.hours);
  if (text(values.title).length < 5) errors.title = 'orgs.errorTitle';
  if (!values.category) errors.category = 'orgs.errorCategory';
  if (!values.district) errors.district = 'orgs.errorDistrict';
  if (!text(values.address)) errors.address = 'orgs.errorAddress';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date ?? '') || values.date < today)
    errors.date = 'orgs.errorDate';
  if (!/^\d{2}:\d{2}$/.test(values.time ?? '')) errors.time = 'orgs.errorTime';
  if (!Number.isInteger(spots) || spots < 1 || spots > ACTIVITY_LIMITS.maxSpots)
    errors.spots = 'orgs.errorSpots';
  // Valandos – sveikas skaičius arba pusė valandos (pvz. 1,5).
  if (!(hours > 0) || hours > ACTIVITY_LIMITS.maxHours || (hours * 2) % 1 !== 0)
    errors.hours = 'orgs.errorHours';
  if (text(values.description).length < ACTIVITY_LIMITS.minDescription)
    errors.description = 'orgs.errorDescription';
  return errors;
}

/** Skaičius iš lauko: priima ir lietuvišką kablelį („1,5“). */
export function parseNumber(value) {
  return Number(String(value ?? '').replace(',', '.'));
}

/** Organizacijos registracija. Juridinio asmens kodas Lietuvoje – 9 skaitmenys. */
export function validateOrganization(values = {}) {
  const errors = {};
  if (text(values.orgName).length < 2) errors.orgName = 'orgs.errorOrgName';
  if (!/^\d{9}$/.test(text(values.orgCode))) errors.orgCode = 'orgs.errorOrgCode';
  if (text(values.person).length < 2) errors.person = 'orgs.errorPerson';
  if (!isEmail(values.email)) errors.email = 'form.errorEmail';
  // Telefonas: skaitmenys, tarpai ir „+“ pradžioje, 8–15 skaitmenų.
  const digits = text(values.phone).replace(/[\s-]/g, '');
  if (!/^\+?\d{8,15}$/.test(digits)) errors.phone = 'orgs.errorPhone';
  return errors;
}

/** Tik el. pašto laukas (pvz. „Pranešk man“). */
export function validateEmailOnly({ email = '' } = {}) {
  return isEmail(email) ? {} : { email: 'form.errorEmail' };
}
