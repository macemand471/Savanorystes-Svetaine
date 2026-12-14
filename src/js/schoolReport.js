// Mokyklos ataskaita (puslapis „Mokykloms“): ta pati lentelė dviem formatais – Excel ir Word.
// Čia tik failo turinys, be naršyklės: taip jį lengva patikrinti testais.
import { buildDocx } from './docx.js';
import { classStatus, schoolTotals } from './progress.js';
import { buildXlsx, STYLE } from './xlsx.js';

/**
 * Ataskaitos turinys. labels – {
 *   title, school, yearLabel, year, dateLabel, date,
 *   headers: [klasė, vadovas, mokinių, įvykdė, būsena],
 *   status: { good, progress, behind }, totalLabel, studentsLabel, doneLabel
 * }.
 */
export function schoolReportData(classes, labels) {
  const totals = schoolTotals(classes);
  return {
    title: `${labels.title} · ${labels.school}`,
    notes: [`${labels.yearLabel}: ${labels.year}`, `${labels.dateLabel}: ${labels.date}`],
    headers: labels.headers,
    rows: classes.map((c) => [c.id, c.teacher, c.students, c.done, labels.status[classStatus(c)]]),
    // Kurios eilutės „gerai sekasi“: jas paryškiname šviesiai žaliai.
    good: classes.map((c) => classStatus(c) === 'good'),
    summary:
      `${labels.totalLabel}: ${totals.students} ${labels.studentsLabel}, ` +
      `${totals.done} ${labels.doneLabel} (${totals.percent}%)`,
  };
}

/** Excel (.xlsx) failo baitai. */
export function schoolReportXlsx(classes, labels) {
  const data = schoolReportData(classes, labels);
  const rows = data.rows.map((row, i) =>
    row.map((value, column) => ({
      value,
      // Skaičiai centruojami, „gerai sekasi“ būsena – šviesiai žaliame fone.
      style:
        typeof value === 'number'
          ? STYLE.number
          : column === row.length - 1 && data.good[i]
            ? STYLE.done
            : STYLE.text,
    })),
  );
  return buildXlsx({
    sheetName: labels.title,
    rows: [
      [{ value: data.title, style: STYLE.title }],
      ...data.notes.map((note) => [{ value: note, style: STYLE.note }]),
      [],
      data.headers.map((name) => ({ value: name, style: STYLE.header })),
      ...rows,
      [],
      [{ value: data.summary, style: STYLE.bold }],
    ],
    widths: [10, 20, 12, 14, 16],
    freezeRow: 5, // stulpelių pavadinimai lieka matomi slenkant
    filterRow: 5, // ir turi filtrų rodykles
  });
}

/** Word (.docx) failo baitai. */
export function schoolReportDocx(classes, labels) {
  const data = schoolReportData(classes, labels);
  return buildDocx({
    title: data.title,
    notes: data.notes,
    headers: data.headers,
    rows: data.rows,
    summary: data.summary,
    highlight: (row) => data.good[data.rows.indexOf(row)],
  });
}
