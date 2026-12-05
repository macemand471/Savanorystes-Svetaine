/**
 * Atrenka savanorystės veiklas pagal miestą, kategoriją ir paieškos tekstą.
 * Tušti filtrai nieko neatmeta. Rezultatas surikiuotas pagal datą.
 */
export function filterOpportunities(items, { city = '', category = '', query = '' } = {}) {
  const q = query.trim().toLocaleLowerCase('lt');
  return items
    .filter((item) => !city || item.city === city)
    .filter((item) => !category || item.category === category)
    .filter(
      (item) =>
        !q ||
        [item.title, item.organization, item.description].some((text) =>
          text.toLocaleLowerCase('lt').includes(q),
        ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Grąžina unikalias, surikiuotas lauko reikšmes (filtrų pasirinkimams). */
export function uniqueValues(items, key) {
  return [...new Set(items.map((item) => item[key]))].sort((a, b) => a.localeCompare(b, 'lt'));
}

/** Formatuoja ISO datą lietuviškai, pvz. „2026 m. gruodžio 19 d.“ */
export function formatDate(iso) {
  return new Intl.DateTimeFormat('lt-LT', { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
}
