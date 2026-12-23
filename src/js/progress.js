// Valandų ir pažangos skaičiavimai mokytojų ir mokyklų puslapiams.

import { buildDocx } from './docx.js';
import { buildXlsx, STYLE } from './xlsx.js';

/** Pažanga iki privalomos normos procentais (0–100). */
export function progressPercent(hours, required) {
  if (!(required > 0)) return 100;
  return Math.min(100, Math.round((Math.max(0, hours) / required) * 100));
}

/** Mokinio būsena: 'done' (norma įvykdyta), 'progress' (dar renka), 'notStarted' (0 val.). */
export function studentStatus(hours, required) {
  if (hours >= required) return 'done';
  if (hours > 0) return 'progress';
  return 'notStarted';
}

/**
 * Ribos klasės būsenai: kokia dalis mokinių jau įvykdė normą.
 * Pvz. 0.7 = 70 %. Komanda gali jas pakeisti čia.
 */
export const CLASS_STATUS_LIMITS = { good: 0.7, progress: 0.4 };

/** Klasės būsena: 'good' (gerai sekasi), 'progress' (vyksta) arba 'behind' (atsilieka). */
export function classStatus({ students, done }, limits = CLASS_STATUS_LIMITS) {
  const share = students > 0 ? done / students : 0;
  if (share >= limits.good) return 'good';
  if (share >= limits.progress) return 'progress';
  return 'behind';
}

/** Visos mokyklos suvestinė: klasių, mokinių skaičius ir kiek procentų mokinių įvykdė normą. */
export function schoolTotals(classes) {
  const students = classes.reduce((sum, c) => sum + c.students, 0);
  const done = classes.reduce((sum, c) => sum + c.done, 0);
  return {
    classes: classes.length,
    students,
    done,
    percent: students > 0 ? Math.round((done / students) * 100) : 0,
  };
}

/** Atrenka klases pagal klasių grupę ('5-8', '1-2', '3-4') ir būseną. Tušti filtrai nieko neatmeta. */
export function filterClasses(classes, { group = '', status = '' } = {}) {
  return classes
    .filter((c) => !group || c.group === group)
    .filter((c) => !status || classStatus(c) === status);
}

// Raidės ir skaičiai klasės kodui. Be 0/O, 1/I/L, kad mokiniai nesupainiotų.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Sukuria atsitiktinį 6 simbolių klasės kodą, pvz. „K7B4QX“. */
export function generateClassCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < 6; i++) code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  return code;
}

/**
 * Patvirtintos klasės valandos, sugrupuotos pagal veiklą – taip, kaip jas veda į el. dienyną: viena
 * veikla, jos partneris, data, valandos ir visi dalyvavę mokiniai. Jei toje pačioje veikloje mokiniai
 * gavo skirtingai valandų, kiekvienam valandų skaičiui – atskira eilutė. Seniausios veiklos – pirmos.
 * schoolName – kas įrašoma prie mokyklos veiklų, nes jos organizacijos neturi.
 */
export function diaryEntries(klass, language, schoolName) {
  const entries = new Map();
  for (const student of klass.students) {
    for (const record of student.confirmed ?? []) {
      const entry = {
        date: record.date,
        activity: record.activity[language] ?? record.activity.lt,
        partner: record.organization
          ? (record.organization[language] ?? record.organization.lt)
          : schoolName,
        hours: record.hours,
      };
      // Mokinys gali turėti dvi visiškai vienodas veiklas tą pačią dieną: tada antroji – kita eilutė,
      // kad jo valandos nedingtų.
      let copy = 0;
      const key = () => JSON.stringify([record.source, ...Object.values(entry), copy]);
      while (entries.get(key())?.ids.has(student.id)) copy++;
      if (!entries.has(key())) entries.set(key(), { ...entry, ids: new Set(), students: [] });
      const found = entries.get(key());
      found.ids.add(student.id);
      found.students.push(student.name);
    }
  }
  return [...entries.values()]
    .map(({ date, activity, partner, hours, students }) => ({
      date,
      activity,
      partner,
      hours,
      students: students.sort((a, b) => a.localeCompare(b, 'lt')),
    }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.activity.localeCompare(b.activity, 'lt'));
}

/**
 * Excel lapas el. dienynui: viena eilutė – viena veikla.
 * labels.diary – { sheetName, title, note, headers, empty, school }, language – 'lt' arba 'en'.
 */
export function diaryXlsxSheet(klass, labels) {
  const { diary, language } = labels;
  const rows = diaryEntries(klass, language, diary.school).map((entry) => [
    { value: entry.date, style: STYLE.wrap },
    { value: entry.activity, style: STYLE.wrap },
    { value: entry.partner, style: STYLE.wrap },
    { value: entry.hours, style: STYLE.number },
    { value: entry.students.length, style: STYLE.number },
    { value: entry.students.join(', '), style: STYLE.wrap },
  ]);
  return {
    sheetName: diary.sheetName,
    rows: [
      [{ value: `${diary.title} · ${klass.name}`, style: STYLE.title }],
      [{ value: diary.note, style: STYLE.note }],
      [],
      diary.headers.map((name) => ({ value: name, style: STYLE.header })),
      ...(rows.length > 0 ? rows : [[{ value: diary.empty, style: STYLE.plain }]]),
    ],
    widths: [12, 34, 30, 11, 11, 70],
    freezeRow: 4,
    filterRow: 4,
  };
}

/**
 * Tvarkinga Excel lentelė vienai klasei: pavadinimas, data, stulpelių pavadinimai žaliame fone,
 * mokiniai pagal abėcėlę ir suvestinė apačioje („Normą įvykdė: 5 iš 20“).
 * labels – { title, dateLabel, date, headers, status: { done, progress, notStarted }, doneLabel, of }.
 */
export function classToXlsxSheet(klass, labels) {
  const students = [...klass.students].sort((a, b) => a.name.localeCompare(b.name, 'lt'));
  const rows = students.map((s) => {
    const status = studentStatus(s.confirmedHours, klass.requiredHours);
    return [
      { value: s.name, style: STYLE.text },
      { value: klass.name, style: STYLE.number },
      { value: s.confirmedHours, style: STYLE.number },
      { value: klass.requiredHours, style: STYLE.number },
      // Excel procentus laiko dalimis: 0,45 rodoma kaip 45 %.
      { value: progressPercent(s.confirmedHours, klass.requiredHours) / 100, style: STYLE.percent },
      { value: labels.status[status], style: status === 'done' ? STYLE.done : STYLE.text },
    ];
  });
  const done = students.filter((s) => s.confirmedHours >= klass.requiredHours).length;

  return {
    sheetName: klass.name,
    rows: [
      [{ value: `${labels.title} · ${klass.name}`, style: STYLE.title }],
      [{ value: `${labels.dateLabel}: ${labels.date}`, style: STYLE.note }],
      [],
      labels.headers.map((name) => ({ value: name, style: STYLE.header })),
      ...rows,
      [],
      [
        {
          value: `${labels.doneLabel}: ${done} ${labels.of} ${students.length}`,
          style: STYLE.bold,
        },
      ],
    ],
    // Plotis simboliais: vardas platesnis, skaičiai siauresni.
    widths: [Math.max(24, ...students.map((s) => s.name.length + 2)), 10, 12, 10, 12, 16],
    freezeRow: 4, // stulpelių pavadinimai lieka matomi slenkant
    filterRow: 4, // ir turi filtrų rodykles
  };
}

/** Sukuria klasės Excel failo baitus: pirmas lapas – mokinių suvestinė, antras – veiklos dienynui. */
export function classToXlsx(klass, labels) {
  return buildXlsx(classToXlsxSheet(klass, labels), diaryXlsxSheet(klass, labels));
}

/**
 * Tvarkingas Word dokumentas vienai klasei: tas pats turinys kaip Excel lentelėje.
 * labels – kaip classToXlsxSheet, dar formatNumber(n): skaičius tekstu pagal kalbą („4,5“).
 */
export function classToDocx(klass, labels) {
  const format = labels.formatNumber ?? String;
  const students = [...klass.students].sort((a, b) => a.name.localeCompare(b.name, 'lt'));
  const done = students.filter((s) => s.confirmedHours >= klass.requiredHours).length;
  const rows = students.map((s) => [
    s.name,
    klass.name,
    format(s.confirmedHours),
    format(klass.requiredHours),
    `${progressPercent(s.confirmedHours, klass.requiredHours)}%`,
    labels.status[studentStatus(s.confirmedHours, klass.requiredHours)],
  ]);
  return buildDocx({
    title: `${labels.title} · ${klass.name}`,
    notes: [`${labels.dateLabel}: ${labels.date}`],
    headers: labels.headers,
    rows,
    summary: `${labels.doneLabel}: ${done} ${labels.of} ${students.length}`,
    // „Įvykdyta“ eilutės – šviesiai žaliame fone.
    highlight: (row) => row[row.length - 1] === labels.status.done,
    second: diaryDocxTable(klass, labels, format),
  });
}

/** Antra Word lentelė – tos pačios veiklos dienynui kaip antrame Excel lape. */
function diaryDocxTable(klass, { diary, language }, format) {
  const entries = diaryEntries(klass, language, diary.school);
  return {
    title: `${diary.title} · ${klass.name}`,
    notes: [entries.length > 0 ? diary.note : diary.empty],
    headers: diary.headers,
    rows: entries.map((entry) => [
      entry.date,
      entry.activity,
      entry.partner,
      format(entry.hours),
      entry.students.length,
      entry.students.join(', '),
    ]),
    shares: [0.13, 0.2, 0.19, 0.11, 0.11, 0.26],
  };
}

/**
 * Mokinio patvirtintos valandos pagal tai, kas jas patvirtino:
 * organization – organizacijų veiklos, school – mokyklos veiklos (patvirtino mokytojas).
 */
export function hoursBySource(records = []) {
  const totals = { organization: 0, school: 0, total: 0 };
  for (const record of records) {
    totals[record.source] += record.hours;
    totals.total += record.hours;
  }
  return totals;
}

/**
 * Kiek laukti, kol panaikinsime laikiną failo nuorodą. Safari (ir iPhone) failą pradeda skaityti
 * tik po paspaudimo, todėl iškart panaikinta nuoroda nutraukia atsisiuntimą.
 */
export const REVOKE_DELAY_MS = 40_000;

/** Atsisiunčia Excel (.xlsx) failą naršyklėje. */
export function downloadXlsx(filename, bytes) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  downloadBlob(filename, new Blob([bytes], { type }));
}

/** Atsisiunčia Word (.docx) failą naršyklėje. */
export function downloadDocx(filename, bytes) {
  const type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  downloadBlob(filename, new Blob([bytes], { type }));
}

/** Bendra atsisiuntimo dalis: laikina nuoroda, paspaudimas, nuorodos panaikinimas po pauzės. */
function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  // Kai kurios naršyklės (senesnis Firefox) paspaudimą vykdo tik nuorodai, esančiai puslapyje.
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
