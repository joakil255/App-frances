// Idioma que se estudia en este teléfono. Queda fuera de la copia de seguridad.
import { toStorageError } from './storage.js';

export const LANG_KEY = 'app-frances-lang';

export function createLangPrefs(backend, { codes, fallback }) {
  return {
    // Nunca lanza: si falta, está dañado o es un código desconocido, el idioma por defecto
    load() {
      try {
        const code = backend.getItem(LANG_KEY);
        return codes.includes(code) ? code : fallback;
      } catch {
        return fallback;
      }
    },

    save(code) {
      try {
        backend.setItem(LANG_KEY, code);
      } catch (error) {
        throw toStorageError(error);
      }
    },
  };
}
