// Pavyzdiniai mokinio profilio duomenys, kol valandų dar nesaugome duomenų bazėje.
// Tekstai – tušti laukeliai [Veikla], [Organizacija]: tikrus duomenis įrašysime patys.
// TODO: privalomas valandų skaičius priklauso nuo klasės (Bendrųjų ugdymo planų 90 ir 101 p.).
// Komanda turi patikrinti tikslų skaičių. Kol kas tai tik pavyzdys.
export const sampleStudent = {
  className: '[Klasė]',
  school: '[Mokykla]',
  requiredHours: 10,
  // status: 'confirmed' (patvirtinta), 'pending' (laukia patvirtinimo), 'rejected' (atmesta)
  activities: [
    {
      id: 1,
      title: '[Veikla]',
      organization: '[Organizacija]',
      date: '2026-11-08',
      hours: 3,
      status: 'confirmed',
    },
    {
      id: 2,
      title: '[Veikla]',
      organization: '[Organizacija]',
      date: '2026-11-22',
      hours: 2,
      status: 'confirmed',
    },
    {
      id: 3,
      title: '[Veikla]',
      organization: '[Organizacija]',
      date: '2026-12-04',
      hours: 2.5,
      status: 'pending',
    },
    {
      id: 4,
      title: '[Veikla]',
      organization: '[Organizacija]',
      date: '2026-10-18',
      hours: 1,
      status: 'rejected',
    },
  ],
};
