// Klausimo formos („Užduoti klausimą“) patikrinimas. Grąžina klaidų sąrašą: { laukas: 'i18n raktas' }.
// Tuščias objektas reiškia, kad viskas gerai.
import { isEmail } from './validate.js';

export const MIN_MESSAGE_LENGTH = 10;

export const MAX_MESSAGE_LENGTH = 2000;

export function validateContact({ email = '', message = '' } = {}) {
  const errors = {};
  if (!isEmail(email)) errors.email = 'contact.errorEmail';
  const length = message.trim().length;
  if (length < MIN_MESSAGE_LENGTH || length > MAX_MESSAGE_LENGTH) {
    errors.message = 'contact.errorMessage';
  }
  return errors;
}
