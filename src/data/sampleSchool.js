// Pavyzdinė mokykla mokyklų puslapiui. Vardai ir skaičiai išgalvoti.
// group: '5-8' (5–8 kl.), '1-2' (I–II gimn.), '3-4' (III–IV gimn.)
// students – mokinių klasėje, done – kiek jau įvykdė valandų normą.
export const sampleSchool = {
  name: { lt: 'Pavyzdinė gimnazija', en: 'Example Gymnasium', ru: 'Примерная гимназия' },
  schoolYear: '2026–2027',
  classes: [
    { id: '5a', group: '5-8', teacher: 'Rasa K.', students: 24, done: 20 },
    { id: '6a', group: '5-8', teacher: 'Tomas L.', students: 26, done: 15 },
    { id: '7a', group: '5-8', teacher: 'Ieva M.', students: 25, done: 6 },
    { id: '8a', group: '5-8', teacher: 'Darius P.', students: 27, done: 13 },
    { id: 'I a', group: '1-2', teacher: 'Agnė S.', students: 28, done: 22 },
    { id: 'I b', group: '1-2', teacher: 'Jonas V.', students: 27, done: 5 },
    { id: 'II a', group: '1-2', teacher: 'Lina B.', students: 26, done: 26 },
    { id: 'II b', group: '1-2', teacher: 'Marius G.', students: 25, done: 15 },
    { id: 'III a', group: '3-4', teacher: 'Eglė D.', students: 24, done: 11 },
    { id: 'III b', group: '3-4', teacher: 'Paulius R.', students: 23, done: 4 },
    { id: 'IV a', group: '3-4', teacher: 'Vaida J.', students: 22, done: 22 },
    { id: 'IV b', group: '3-4', teacher: 'Andrius Š.', students: 21, done: 18 },
  ],
  teachers: [
    { name: 'Rasa K.', email: 'rasa.k@mokykla.example', classId: '5a', status: 'joined' },
    { name: 'Agnė S.', email: 'agne.s@mokykla.example', classId: 'I a', status: 'joined' },
    { name: 'Marius G.', email: 'marius.g@mokykla.example', classId: 'II b', status: 'invited' },
    { name: 'Eglė D.', email: 'egle.d@mokykla.example', classId: 'III a', status: 'joined' },
    { name: 'Andrius Š.', email: 'andrius.s@mokykla.example', classId: 'IV b', status: 'invited' },
  ],
};
