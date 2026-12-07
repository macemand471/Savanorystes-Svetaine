// Kontaktų formos patikrinimas. Grąžina klaidų sąrašą: { laukas: 'i18n raktas' }.
// Tuščias objektas reiškia, kad viskas gerai.
import { isEmail } from './validate.js';

export const MIN_MESSAGE_LENGTH = 10;

export function validateContact({ name = '', email = '', message = '' } = {}) {
  const errors = {};
  if (!name.trim()) errors.name = 'contact.errorName';
  if (!isEmail(email)) errors.email = 'contact.errorEmail';
  if (message.trim().length < MIN_MESSAGE_LENGTH) errors.message = 'contact.errorMessage';
  return errors;
}
