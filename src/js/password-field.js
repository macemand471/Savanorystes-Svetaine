// Slaptažodžio laukas su „akute“ (rodyti / slėpti) ir stiprumo juostele.
// Naudoja registracija, prisijungimas ir naujo slaptažodžio forma.
import { passwordStrength } from './validate.js';

export function setupPasswordField(form) {
  const input = form.elements.password;
  const eye = form.querySelector('[data-show-password]');
  eye?.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
  });
  // Juostelė po slaptažodžiu: 0–3 pagal ilgį ir įvairumą (tik užuomina, ne taisyklė).
  const meter = form.querySelector('[data-meter]');
  if (meter)
    input.addEventListener('input', () => {
      meter.dataset.level = String(passwordStrength(input.value));
    });
  // Išvalius formą (uždarytas langas) slaptažodis vėl paslėptas, o juostelė tuščia.
  form.addEventListener('reset', () => {
    input.type = 'password';
    eye?.setAttribute('aria-pressed', 'false');
    if (meter) meter.dataset.level = '0';
  });
}

/** Kratymo animacija, kai forma turi klaidų. */
export function shake(form) {
  form.classList.remove('is-shaking');
  void form.offsetWidth; // leidžia animacijai prasidėti iš naujo
  form.classList.add('is-shaking');
}

/** Siuntimo mygtukas: išjungiamas ir rodo ratuką, kol laukiame serverio (apsauga nuo dvigubo paspaudimo). */
export function setLoading(form, loading) {
  const button = form.querySelector('button[type=submit]');
  button.disabled = loading;
  button.classList.toggle('is-loading', loading);
}
