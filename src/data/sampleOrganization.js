// Pavyzdiniai organizacijos skydelio duomenys valandų tvirtinimui, kol registracijų į veiklas
// nesaugome duomenų bazėje. Pačios veiklos jau saugomos duomenų bazėje (orgActivities.js).
// Tekstai – tušti laukeliai [Organizacija], [Veikla]: tikrus duomenis įrašysime patys.
export const sampleOrganization = {
  name: '[Organizacija]',
  city: 'Vilnius',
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
