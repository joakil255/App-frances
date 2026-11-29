// Entrada de la app. Un teléfono sin datos primero elige idioma (sin crear almacenes ni rutas);
// con datos, arranca la app de siempre (js/main.js).
import { createLangPrefs, needsFirstChoice } from './lib/lang-prefs.js';
import { watchForUpdates, applyUpdate } from './update.js';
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
  document.title = '¿Qué idioma estudias? · App de francés';
  initFirstUse({
    languages: LANGUAGES,
    langPrefs: createLangPrefs(backend, { codes: languageRegistry.codes(), fallback: 'fr' }),
    go: (hash) => { location.hash = hash; },
    reload: () => location.reload(),
  });
} else {
  await import('./main.js');
}

// Service worker en las dos rutas: el primer uso también debe quedar disponible sin conexión
// Muestra el aviso «Actualizar» cuando hay una versión nueva esperando
function showUpdateBanner(worker) {
  const banner = document.querySelector('.update-banner');
  const button = banner.querySelector('.update-button');
  button.onclick = () => {
    button.disabled = true;
    applyUpdate(worker, navigator.serviceWorker, () => location.reload());
  };
  banner.hidden = false;
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js')
    .then((registration) => watchForUpdates(registration, navigator.serviceWorker, showUpdateBanner))
    .catch((error) => console.warn('No se pudo registrar el service worker:', error));
}
