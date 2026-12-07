// Pavyzdinė organizacijos veikla, po kurios reikia patvirtinti mokinių valandas. Vardai išgalvoti.
export const orgPending = {
  activity: {
    lt: 'Pasivaikščiojimai su prieglaudos šunimis',
    en: 'Walking shelter dogs',
    ru: 'Прогулки с собаками из приюта',
  },
  date: '2026-12-05',
  address: 'Antakalnio g. 40',
  students: [
    { id: 1, name: 'Mokinė G', school: 'Pavyzdinė gimnazija, 8a', hours: 3 },
    { id: 2, name: 'Mokinys H', school: 'Pavyzdinė gimnazija, 8a', hours: 3 },
    { id: 3, name: 'Mokinė I', school: 'Antakalnio progimnazija, 6b', hours: 2 },
    { id: 4, name: 'Mokinys J', school: 'Žirmūnų gimnazija, II a', hours: 3 },
  ],
};
