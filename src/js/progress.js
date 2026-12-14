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

function csvCell(value) {
  const text = String(value);
  // Apsauga nuo formulių įterpimo skaičiuoklėse ir kabučių pabėgimas.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Paverčia eilutes CSV tekstu.
 * Skirtukas „;“, nes lietuviškas Excel jį naudoja pagal nutylėjimą.
 */
export function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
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

/** Sukuria klasės Excel failo baitus. */
export function classToXlsx(klass, labels) {
  return buildXlsx(classToXlsxSheet(klass, labels));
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
  });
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

/** Atsisiunčia CSV failą naršyklėje. BOM – kad Excel teisingai rodytų lietuviškas raides. */
export function downloadCsv(filename, csv) {
  downloadBlob(filename, new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
}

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
