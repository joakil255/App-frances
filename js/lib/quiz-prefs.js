// Ajustes del quiz que se recuerdan en este teléfono (fuera de la copia de seguridad). Sin DOM; nunca lanza.
export const QUIZ_PREFS_KEY = 'app-frances-quiz';

export function createQuizPrefs(backend) {
  return {
    load() {
      let doc = null;
      try {
        doc = JSON.parse(backend.getItem(QUIZ_PREFS_KEY));
      } catch {
        // dañado o bloqueado: valores por defecto
      }
      return { questionPinyin: doc?.questionPinyin === 'after' ? 'after' : 'always' };
    },
    // Hoy solo hay un ajuste; si el navegador no deja guardar, no se recuerda
    save({ questionPinyin }) {
      try {
        backend.setItem(QUIZ_PREFS_KEY, JSON.stringify({ questionPinyin }));
      } catch {
        // no se recuerda; no es grave
      }
    },
  };
}
