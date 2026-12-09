// Pavyzdiniai mokytojo erdvės duomenys, kol klasių ir valandų nesaugome duomenų bazėje.
// Vardai išgalvoti, tekstai [Mokykla] – tušti laukeliai.
// TODO: privalomas valandų skaičius priklauso nuo klasės (Bendrųjų ugdymo planų 90 ir 101 p.).
// Komanda turi patikrinti tikslius skaičius. Kol kas requiredHours – tik pavyzdys.
export const sampleTeacher = {
  school: '[Mokykla]',
  schoolYear: '2026–2027',
  classes: [
    {
      id: 1,
      name: '7b',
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
      // Mokyklos veiklų valandos, kurias mokytojas tvirtina pats.
      // Mokyklos veiklos pačios saugomos naršyklėje (žr. schoolActivities.js), čia tik pavadinimas ir data.
      pending: [
        {
          id: 1,
          studentId: 3,
          activity: { lt: 'Mokyklos kiemo talka', en: 'School yard clean-up' },
          date: '2026-12-04',
          hours: 2,
        },
        {
          id: 2,
          studentId: 5,
          activity: { lt: 'Mokyklos kiemo talka', en: 'School yard clean-up' },
          date: '2026-12-04',
          hours: 2,
        },
        {
          id: 3,
          studentId: 6,
          activity: { lt: 'Pagalba mokyklos bibliotekoje', en: 'Helping in the school library' },
          date: '2026-12-02',
          hours: 1.5,
        },
      ],
    },
    {
      id: 2,
      name: '8a',
      joinCode: 'M8A2RT',
      requiredHours: 10,
      students: [
        { id: 7, name: 'Mokinė G', confirmedHours: 11 },
        { id: 8, name: 'Mokinys H', confirmedHours: 10 },
        { id: 9, name: 'Mokinė K', confirmedHours: 10 },
        { id: 10, name: 'Mokinys L', confirmedHours: 6 },
        { id: 11, name: 'Mokinė M', confirmedHours: 3 },
      ],
      pending: [
        {
          id: 4,
          studentId: 10,
          activity: { lt: 'Mokyklos kiemo talka', en: 'School yard clean-up' },
          date: '2026-12-04',
          hours: 2,
        },
      ],
    },
    {
      id: 3,
      name: 'II c',
      joinCode: 'P2C9WN',
      requiredHours: 20,
      students: [
        { id: 12, name: 'Mokinys N', confirmedHours: 20 },
        { id: 13, name: 'Mokinė O', confirmedHours: 14 },
        { id: 14, name: 'Mokinys P', confirmedHours: 9.5 },
        { id: 15, name: 'Mokinė R', confirmedHours: 0 },
      ],
      pending: [
        {
          id: 5,
          studentId: 13,
          activity: { lt: 'Pagalba mokyklos bibliotekoje', en: 'Helping in the school library' },
          date: '2026-12-02',
          hours: 1.5,
        },
      ],
    },
  ],
};
