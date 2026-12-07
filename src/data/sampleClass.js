// Pavyzdinė klasė mokytojų puslapiui. Vardai išgalvoti.
// TODO: privalomas valandų skaičius priklauso nuo klasės (Bendrųjų ugdymo planų 90 ir 101 p.).
// Komanda turi patikrinti tikslų skaičių. Kol kas tai tik pavyzdys.
export const sampleClass = {
  name: '7b',
  school: { lt: 'Pavyzdinė gimnazija', en: 'Example Gymnasium', ru: 'Примерная гимназия' },
  schoolYear: '2026–2027',
  joinCode: 'K7B4QX',
  requiredHours: 10,
  students: [
    { id: 1, name: 'Mokinys A', confirmedHours: 12 },
    { id: 2, name: 'Mokinė B', confirmedHours: 10 },
    { id: 3, name: 'Mokinys C', confirmedHours: 7 },
    { id: 4, name: 'Mokinė D', confirmedHours: 4.5 },
    { id: 5, name: 'Mokinys E', confirmedHours: 2 },
    { id: 6, name: 'Mokinė F', confirmedHours: 0 },
  ],
  // Mokyklos veiklos, kurias mokytojas pats patvirtina.
  pending: [
    {
      id: 1,
      studentId: 3,
      hours: 2,
      date: '2026-12-04',
      activity: {
        lt: 'Mokyklos kiemo talka',
        en: 'School yard clean-up',
        ru: 'Уборка школьного двора',
      },
    },
    {
      id: 2,
      studentId: 5,
      hours: 2,
      date: '2026-12-04',
      activity: {
        lt: 'Mokyklos kiemo talka',
        en: 'School yard clean-up',
        ru: 'Уборка школьного двора',
      },
    },
    {
      id: 3,
      studentId: 6,
      hours: 1.5,
      date: '2026-12-02',
      activity: {
        lt: 'Pagalba mokyklos bibliotekoje',
        en: 'Helping in the school library',
        ru: 'Помощь в школьной библиотеке',
      },
    },
  ],
};
