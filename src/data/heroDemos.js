// Pavyzdiniai duomenys puslapių „Mokytojams“ ir „Organizacijoms“ viršui.
// Vardai ir skaičiai išgalvoti. Tikri duomenys čia nerodomi.

// Mokytojams: vienos klasės mokinių valandos.
// norm – pavyzdinė valandų norma. Tikrą normą komanda dar tikrina (žr. CLAUDE.md),
// todėl ji laikoma čia, pavyzdiniuose duomenyse, o ne kode.
export const sampleClassHours = {
  className: '7a',
  norm: 20,
  students: [
    { name: 'Rasa K.', hours: 20 },
    { name: 'Tomas L.', hours: 14 },
    { name: 'Ieva M.', hours: 4 },
    { name: 'Darius P.', hours: 11 },
    { name: 'Lina B.', hours: 20 },
  ],
};

// Organizacijoms: vienos įvykusios veiklos bilietas.
export const sampleTicket = {
  students: 12,
  hours: 36,
};
