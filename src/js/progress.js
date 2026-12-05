/** Pažanga iki privalomos normos procentais (0–100). */
export function progressPercent(hours, required) {
  if (!(required > 0)) return 100;
  return Math.min(100, Math.round((Math.max(0, hours) / required) * 100));
}

function csvCell(value) {
  const text = String(value);
  // Apsauga nuo formulių įterpimo skaičiuoklėse ir kabučių pabėgimas.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Sukuria CSV tekstą elektroniniam dienynui.
 * Skirtukas „;“, nes lietuviškas Excel jį naudoja pagal nutylėjimą.
 */
export function classToCsv(klass, headers) {
  const rows = [
    headers,
    ...klass.students.map((s) => [
      s.name,
      klass.name,
      String(s.confirmedHours).replace('.', ','),
      klass.requiredHours,
      `${progressPercent(s.confirmedHours, klass.requiredHours)}%`,
      s.reflections,
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
}
