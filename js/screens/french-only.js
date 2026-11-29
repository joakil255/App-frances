// Pantallas que por ahora solo existen en francés: con otro idioma activo se muestra una nota
// con el enlace de vuelta (también si alguien escribe la dirección a mano).
export const FRENCH_ONLY_SCREENS = ['build', 'reader', 'chat'];
export const FRENCH_ONLY_NOTE = 'Por ahora, solo en francés.';

export function frenchOnlyRoute(screenId, langCode) {
  return langCode !== 'fr' && FRENCH_ONLY_SCREENS.includes(screenId);
}

// Todo se escribe con textContent
export function renderFrenchOnly(section, { title, backHref, backLabel }) {
  section.querySelector('#french-only-title').textContent = title;
  section.querySelector('#french-only-note').textContent = FRENCH_ONLY_NOTE;
  section.querySelector('#french-only-back-label').textContent = backLabel;
  section.querySelector('#french-only-back').href = backHref;
}
