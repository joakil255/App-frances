// Entrada de la app. Un teléfono sin datos primero elige idioma (sin crear almacenes ni rutas);
// con datos, arranca la app de siempre (js/main.js).
import { createLangPrefs, needsFirstChoice } from './lib/lang-prefs.js';
import { initFirstUse } from './screens/first-use.js';
import { LANGUAGES, languageRegistry } from './lang/index.js';

// Igual que en main.js: localStorage puede estar bloqueado
function storageOrBlocked() {
  try {
    return window.localStorage;
  } catch {
    return { getItem() { throw new Error('localStorage bloqueado'); } };
  }
}

const backend = storageOrBlocked();
if (needsFirstChoice(backend)) {
  // Ninguna otra pantalla ni la navegación se ve mientras se elige
  for (const section of document.querySelectorAll('main > section')) section.hidden = true;
  document.querySelector('.nav').hidden = true;
  document.getElementById('screen-first-use').hidden = false;
  document.title = 'Elige tu idioma · App de francés';
  initFirstUse({
    languages: LANGUAGES,
    langPrefs: createLangPrefs(backend, { codes: languageRegistry.codes(), fallback: 'fr' }),
    go: (hash) => { location.hash = hash; },
    reload: () => location.reload(),
  });
} else {
  await import('./main.js');
}
