// Formų patikrinimai. Kiekviena funkcija grąžina klaidas: { laukas: 'i18n raktas' }.
// Tuščias objektas reiškia, kad viskas gerai.

// Paprastas el. pašto patikrinimas: kažkas@kažkas.kažkas, be tarpų.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isEmail(value = '') {
  return EMAIL_PATTERN.test(String(value).trim());
}

const text = (value) => String(value ?? '').trim();

// Vardas ir pavardė: tik raidės, tarpai, brūkšnelis ir apostrofas (pvz., „Ona-Marija“, „O'Neil“).
// Taip į tėvų laišką negalima įrašyti nuorodos ar kito teksto. Ta pati taisyklė – validate.php (NAME_PATTERN).
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;
const validName = (name) => name.length >= 2 && name.length <= 60 && NAME_PATTERN.test(name);

/** Nauja klasė (mokytojų puslapis). */
export function validateNewClass({ className = '', school = '' } = {}) {
  const errors = {};
  const name = text(className);
  if (!name || name.length > 10) errors.className = 'teachers.errorClass';
  if (!text(school)) errors.school = 'teachers.errorSchool';
  return errors;
}

export const CLASS_LIMITS = { maxName: 10, maxHours: 200, maxDescription: 300 };

/**
 * Klasės redagavimas (mokytojo erdvė): pavadinimas, valandų norma ir nebūtinas aprašymas.
 * Norma – sveikas arba su puse valandos (pvz. 10 arba 12,5).
 */
export function validateClassEdit({ className = '', requiredHours = '', description = '' } = {}) {
  const errors = {};
  const name = text(className);
  if (!name || name.length > CLASS_LIMITS.maxName) errors.className = 'teachers.errorClass';
  const hours = parseNumber(requiredHours);
  if (!(hours > 0) || hours > CLASS_LIMITS.maxHours || (hours * 2) % 1 !== 0)
    errors.requiredHours = 'tch.errorNorm';
  if (text(description).length > CLASS_LIMITS.maxDescription)
    errors.description = 'tch.errorClassDescription';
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

/**
 * Mokytojo kuriama mokyklos veikla (mokytojo erdvė). `classIds` – pažymėtos klasės (masyvas),
 * `schoolWide` – veikla visai mokyklai (tada klasių žymėti nereikia).
 * Klaidų tekstai tie patys kaip organizacijų veiklos formoje, išskyrus klasių pasirinkimą.
 */
export function validateSchoolActivity(values = {}, today = '2000-01-01') {
  const errors = {};
  const spots = parseNumber(values.spots);
  const hours = parseNumber(values.hours);
  if (text(values.title).length < 5) errors.title = 'orgs.errorTitle';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.date ?? '') || values.date < today)
    errors.date = 'orgs.errorDate';
  // Pradžios laikas „HH:MM“, pvz. „14:30“ (tokį duoda <input type="time">).
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time ?? '')) errors.time = 'orgs.errorTime';
  if (!(hours > 0) || hours > ACTIVITY_LIMITS.maxHours || (hours * 2) % 1 !== 0)
    errors.hours = 'orgs.errorHours';
  if (!Number.isInteger(spots) || spots < 1 || spots > ACTIVITY_LIMITS.maxSpots)
    errors.spots = 'orgs.errorSpots';
  const noClasses = !Array.isArray(values.classIds) || values.classIds.length === 0;
  if (!values.schoolWide && noClasses) errors.classIds = 'tch.errorClasses';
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

// ---------- Registracija ----------

export const REGISTER_ROLES = ['student', 'teacher', 'organization', 'school'];
export const PASSWORD_LIMITS = { min: 8, max: 72 };

export const STUDENT_GRADES = [5, 6, 7, 8, 9, 10, 11, 12];

// Mokinio amžius pagal gimimo metus (tos pačios ribos kaip serveryje, _lib/validate.php).
export const STUDENT_AGE = { min: 9, max: 21, consent: 14 };

/** Gimimo metų pasirinkimai: nuo jauniausio (9 m.) iki vyriausio (21 m.) mokinio. */
export function birthYearOptions(currentYear) {
  const years = [];
  for (let age = STUDENT_AGE.min; age <= STUDENT_AGE.max; age++) years.push(currentYear - age);
  return years;
}

/**
 * Ar mokiniui jau 14 metų: 'over14', 'under14' arba 'ask', kai tais metais jam sueina 14
 * ir reikia paklausti, ar gimtadienis jau buvo (`birthday`: 'yes' / 'no').
 */
export function studentAgeGroup(birthYear, birthday, currentYear) {
  const age = currentYear - Number(birthYear);
  if (age > STUDENT_AGE.consent) return 'over14';
  if (age < STUDENT_AGE.consent) return 'under14';
  if (birthday === 'yes') return 'over14';
  if (birthday === 'no') return 'under14';
  return 'ask';
}

/**
 * Kurie papildomi laukai reikalingi kiekvienai rolei. Mokiniui – mokykla, klasė ir gimimo metai
 * (gimtadienio klausimas ir tėvų el. paštas – tik kai reikia, žr. validateStudentFields).
 */
export function roleFields(role) {
  if (role === 'organization' || role === 'school') return ['placeName', 'code'];
  if (role === 'teacher') return ['placeName'];
  if (role === 'student') return ['placeName', 'grade', 'birthYear'];
  return [];
}

const validPlaceName = (place) => text(place).length >= 2 && text(place).length <= 150;
const validGrade = (grade) => STUDENT_GRADES.includes(Number(grade));

/** Mokinio profilis: mokykla ir klasė (/api/mokinys/profilis.php). */
export function validateSchoolAndGrade({ placeName, grade } = {}) {
  const errors = {};
  if (!validPlaceName(placeName)) errors.placeName = 'register.errorPlaceName';
  if (!validGrade(grade)) errors.grade = 'register.errorGrade';
  return errors;
}

/** Mokinio laukai: klasė 5–12, gimimo metai, o jaunesniam nei 14 m. – tėvų el. paštas. */
function validateStudentFields(values, currentYear) {
  const errors = {};
  if (!validGrade(values.grade)) errors.grade = 'register.errorGrade';
  const year = Number(values.birthYear);
  if (!birthYearOptions(currentYear).includes(year)) {
    errors.birthYear = 'register.errorBirthYear';
    return errors;
  }
  const group = studentAgeGroup(year, values.birthday, currentYear);
  if (group === 'ask') errors.birthday = 'register.errorBirthday';
  if (group === 'under14') {
    const parent = text(values.parentEmail).toLowerCase();
    if (!isEmail(parent)) errors.parentEmail = 'form.errorEmail';
    else if (parent === text(values.email).toLowerCase())
      errors.parentEmail = 'register.errorParentSame';
  }
  return errors;
}

/**
 * Registracijos forma. Tos pačios taisyklės kaip serveryje (public/api/_lib/validate.php).
 * `agree` – ar pažymėtas sutikimas su privatumo politika (true/false).
 */
export function validateRegistration(values = {}, currentYear = new Date().getFullYear()) {
  const errors = {};
  const role = values.role ?? '';
  if (!REGISTER_ROLES.includes(role)) errors.role = 'register.errorRole';

  const first = text(values.firstName);
  const last = text(values.lastName);
  if (!validName(first)) errors.firstName = 'register.errorFirstName';
  if (!validName(last)) errors.lastName = 'register.errorLastName';
  if (!isEmail(values.email)) errors.email = 'form.errorEmail';

  // Slaptažodžio netrimuojame. Ilgis baitais (UTF-8), nes taip skaičiuoja serveris.
  const password = String(values.password ?? '');
  const bytes = new TextEncoder().encode(password).length;
  if ([...password].length < PASSWORD_LIMITS.min || bytes > PASSWORD_LIMITS.max)
    errors.password = 'register.errorPassword';

  const needed = roleFields(role);
  if (needed.includes('placeName') && !validPlaceName(values.placeName))
    errors.placeName = 'register.errorPlaceName';
  if (needed.includes('code') && !/^\d{9}$/.test(text(values.code)))
    errors.code = 'register.errorCode';
  if (role === 'student') Object.assign(errors, validateStudentFields(values, currentYear));

  if (values.agree !== true) errors.agree = 'register.errorAgree';
  return errors;
}

/**
 * Slaptažodžio stiprumo užuomina 0–3: ilgis ir ar yra skirtingų rūšių simbolių
 * (mažosios, didžiosios raidės, skaičiai, kiti ženklai). Naudojama tik juostelei.
 */
export function passwordStrength(password = '') {
  if ([...password].length < PASSWORD_LIMITS.min) return password ? 1 : 0;
  const kinds = [/[a-ząčęėįšųūž]/, /[A-ZĄČĘĖĮŠŲŪŽ]/, /\d/, /[^\p{L}\d]/u].filter((re) =>
    re.test(password),
  ).length;
  return password.length >= 12 || kinds >= 3 ? 3 : 2;
}

// ---------- Prisijungimas ir slaptažodis ----------

/** Prisijungimo forma. Slaptažodžio taisyklių čia netikriname – tik ar jis įrašytas. */
export function validateLogin({ email = '', password = '' } = {}) {
  const errors = {};
  if (!isEmail(email)) errors.email = 'form.errorEmail';
  if (!String(password)) errors.password = 'login.errorPassword';
  return errors;
}

/** Administratoriaus kodas iš laiško: 6 skaitmenys (tarpai nesvarbūs, pvz., nukopijavus). */
export function validateLoginCode({ code = '' } = {}) {
  return /^\d{6}$/.test(String(code).replace(/\s/g, '')) ? {} : { code: 'login.errorCode' };
}

/** Naujo slaptažodžio forma. Tos pačios taisyklės kaip registracijoje. */
export function validateNewPassword({ password = '' } = {}) {
  const value = String(password);
  const bytes = new TextEncoder().encode(value).length;
  return [...value].length < PASSWORD_LIMITS.min || bytes > PASSWORD_LIMITS.max
    ? { password: 'register.errorPassword' }
    : {};
}
