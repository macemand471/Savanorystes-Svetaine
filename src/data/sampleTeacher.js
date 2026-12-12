// Pavyzdiniai mokytojo erdvės duomenys, kol klasių ir valandų nesaugome duomenų bazėje.
// Vardai išgalvoti, tekstai [Mokykla] – tušti laukeliai. Organizacijos – bendri pavyzdžiai, ne tikros.
// TODO: privalomas valandų skaičius priklauso nuo klasės (Bendrųjų ugdymo planų 90 ir 101 p.).
// Komanda turi patikrinti tikslius skaičius. Kol kas requiredHours – tik pavyzdys.

// Pavyzdinės organizacijos ir jų veiklos (lt ir en).
const SHELTER = { lt: 'Gyvūnų prieglauda', en: 'Animal shelter' };
const SENIORS = { lt: 'Senjorų namai', en: 'Care home' };
const FOOD = { lt: 'Maisto dalijimo punktas', en: 'Food sharing point' };
const COMMUNITY = { lt: 'Bendruomenės centras', en: 'Community centre' };

const DOGS = { lt: 'Šunų vedžiojimas', en: 'Walking dogs' };
const AFTERNOON = { lt: 'Popietė su senjorais', en: 'Afternoon with older people' };
const CARDS = { lt: 'Kalėdinių atvirukų dirbtuvės', en: 'Christmas card workshop' };
const SORTING = { lt: 'Maisto rūšiavimas', en: 'Sorting food' };
const PARK = { lt: 'Parko tvarkymas', en: 'Park clean-up' };

// Mokyklos veiklos, kurių valandas mokytojas jau patvirtino.
const OPEN_DAY = { lt: 'Atvirų durų diena', en: 'School open day' };
const LIBRARY = { lt: 'Pagalba mokyklos bibliotekoje', en: 'Helping in the school library' };

/** Valandos, kurias patvirtino organizacija (mokytojas jas tik mato). */
const org = (organization, activity, date, hours) => ({
  source: 'organization',
  organization,
  activity,
  date,
  hours,
});
/** Mokyklos veiklos valandos, kurias patvirtino mokytojas. */
const school = (activity, date, hours) => ({ source: 'school', activity, date, hours });

// Pavyzdiniai mokinių prašymai prisijungti prie klasės (mokytojas priima arba atmeta).
const request = (id, name, grade, birthYear, requestedAt) => ({
  id,
  name,
  grade,
  birthYear,
  consent: 'ok',
  requestedAt,
});

// Kiekvienas mokinys turi confirmed – patvirtintų valandų sąrašą.
// Bendrą valandų skaičių (confirmedHours) apskaičiuoja teacherClasses.js.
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
        {
          id: 1,
          name: 'Mokinys A',
          confirmed: [
            org(SHELTER, DOGS, '2026-10-18', 3),
            org(FOOD, SORTING, '2026-11-08', 4),
            org(SENIORS, AFTERNOON, '2026-11-22', 2),
            school(OPEN_DAY, '2026-10-10', 3),
          ],
        },
        {
          id: 2,
          name: 'Mokinė B',
          confirmed: [
            org(SHELTER, DOGS, '2026-10-18', 3),
            org(COMMUNITY, PARK, '2026-11-15', 4),
            school(OPEN_DAY, '2026-10-10', 3),
          ],
        },
        {
          id: 3,
          name: 'Mokinys C',
          confirmed: [org(FOOD, SORTING, '2026-11-08', 4), school(OPEN_DAY, '2026-10-10', 3)],
        },
        {
          id: 4,
          name: 'Mokinė D',
          confirmed: [
            org(SENIORS, AFTERNOON, '2026-11-22', 2),
            org(FOOD, SORTING, '2026-11-29', 2.5),
          ],
        },
        { id: 5, name: 'Mokinys E', confirmed: [org(SHELTER, DOGS, '2026-11-01', 2)] },
        { id: 6, name: 'Mokinė F', confirmed: [] },
      ],
      requests: [
        request(16, 'Mokinys S', 7, 2013, '2026-12-08'),
        request(17, 'Mokinė T', 7, 2013, '2026-12-09'),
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
        {
          id: 7,
          name: 'Mokinė G',
          confirmed: [
            org(COMMUNITY, PARK, '2026-10-25', 4),
            org(SHELTER, DOGS, '2026-11-01', 3),
            org(FOOD, SORTING, '2026-11-29', 4),
          ],
        },
        {
          id: 8,
          name: 'Mokinys H',
          confirmed: [
            org(COMMUNITY, PARK, '2026-10-25', 4),
            org(SHELTER, DOGS, '2026-11-01', 3),
            school(OPEN_DAY, '2026-10-10', 3),
          ],
        },
        {
          id: 9,
          name: 'Mokinė K',
          confirmed: [
            org(SENIORS, AFTERNOON, '2026-11-22', 2),
            org(FOOD, SORTING, '2026-11-08', 4),
            org(COMMUNITY, PARK, '2026-10-25', 4),
          ],
        },
        {
          id: 10,
          name: 'Mokinys L',
          confirmed: [org(SHELTER, DOGS, '2026-11-01', 3), school(OPEN_DAY, '2026-10-10', 3)],
        },
        { id: 11, name: 'Mokinė M', confirmed: [school(OPEN_DAY, '2026-10-10', 3)] },
      ],
      requests: [request(18, 'Mokinys U', 8, 2012, '2026-12-09')],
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
        {
          id: 12,
          name: 'Mokinys N',
          confirmed: [
            org(SHELTER, DOGS, '2026-10-18', 3),
            org(SENIORS, AFTERNOON, '2026-11-22', 2),
            org(FOOD, SORTING, '2026-11-08', 4),
            org(COMMUNITY, PARK, '2026-10-25', 4),
            org(SENIORS, CARDS, '2026-12-06', 4),
            school(OPEN_DAY, '2026-10-10', 3),
          ],
        },
        {
          id: 13,
          name: 'Mokinė O',
          confirmed: [
            org(FOOD, SORTING, '2026-11-08', 4),
            org(COMMUNITY, PARK, '2026-10-25', 4),
            org(SHELTER, DOGS, '2026-11-01', 3),
            school(OPEN_DAY, '2026-10-10', 3),
          ],
        },
        {
          id: 14,
          name: 'Mokinys P',
          confirmed: [
            org(SENIORS, AFTERNOON, '2026-11-22', 2),
            org(FOOD, SORTING, '2026-11-29', 4),
            org(SHELTER, DOGS, '2026-11-01', 2),
            school(LIBRARY, '2026-11-20', 1.5),
          ],
        },
        { id: 15, name: 'Mokinė R', confirmed: [] },
      ],
      requests: [],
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
