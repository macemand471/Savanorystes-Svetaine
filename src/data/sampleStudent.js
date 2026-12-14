// Mokinio profilio nustatymai, kurių dar nesaugome duomenų bazėje.
// Numatytas privalomas valandų skaičius: rodomas, kol mokinys neprisijungė prie klasės
// (klasėje – mokytojo nustatyta norma, žr. requiredHoursFor). Bendrųjų ugdymo planų 90 ir 101 p.
// Komanda turi patikrinti tikslų skaičių. Kol kas tai tik pavyzdys.
export const sampleStudent = {
  requiredHours: 10,
};

// Pavyzdinė „Tavo valandos“ kortelė puslapyje /mokiniams (tikrų mokinio duomenų čia nėra).
export const sampleStudentPreview = {
  confirmedHours: 6,
  activities: 3,
};
