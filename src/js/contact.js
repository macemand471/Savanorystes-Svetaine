// Kontaktų formos patikrinimas. Grąžina klaidų sąrašą: { laukas: 'i18n raktas' }.
// Tuščias objektas reiškia, kad viskas gerai.

// Paprastas el. pašto patikrinimas: kažkas@kažkas.kažkas, be tarpų.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_MESSAGE_LENGTH = 10;

export function validateContact({ name = '', email = '', message = '' } = {}) {
  const errors = {};
  if (!name.trim()) errors.name = 'contact.errorName';
  if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'contact.errorEmail';
  if (message.trim().length < MIN_MESSAGE_LENGTH) errors.message = 'contact.errorMessage';
  return errors;
}
