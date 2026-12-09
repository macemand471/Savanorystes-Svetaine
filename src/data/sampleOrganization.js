// Pavyzdiniai organizacijos skydelio duomenys, kol veiklų ir registracijų nesaugome duomenų bazėje.
// Tekstai – tušti laukeliai [Organizacija], [Veikla]: tikrus duomenis įrašysime patys.
export const sampleOrganization = {
  name: '[Organizacija]',
  city: 'Vilnius',
  // status: 'upcoming' (artėja), 'draft' (juodraštis, mokiniai nemato), 'past' (įvyko)
  activities: [
    { id: 1, title: '[Veikla]', date: '2026-12-19', registered: 8, spots: 12, status: 'upcoming' },
    { id: 2, title: '[Veikla]', date: '2027-01-10', registered: 3, spots: 10, status: 'upcoming' },
    { id: 3, title: '[Veikla]', date: '2027-02-02', registered: 0, spots: 15, status: 'draft' },
    { id: 4, title: '[Veikla]', date: '2026-12-05', registered: 4, spots: 6, status: 'past' },
  ],
  // Įvykusi veikla, po kurios reikia patvirtinti mokinių valandas. Vardai išgalvoti.
  pending: {
    title: '[Veikla]',
    date: '2026-12-05',
    address: '[Adresas]',
    students: [
      { id: 1, name: 'Mokinė G', school: 'Pavyzdinė gimnazija, 8a', hours: 3 },
      { id: 2, name: 'Mokinys H', school: 'Pavyzdinė gimnazija, 8a', hours: 3 },
      { id: 3, name: 'Mokinė I', school: 'Antakalnio progimnazija, 6b', hours: 2 },
      { id: 4, name: 'Mokinys J', school: 'Žirmūnų gimnazija, II a', hours: 3 },
    ],
  },
};
