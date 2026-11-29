// Arranque de la app: navegación entre pantallas sin recargar la página
// y registro del service worker (funcionamiento sin conexión)
import { SCREENS, resolveRoute, routeParam, tabFor, redirectFor } from './lib/router.js';
import { watchForUpdates, applyUpdate } from './update.js';
import { createWordStore } from './lib/storage.js';
import { INITIAL_WORDS } from './data/initial-words.js';
import { LANGUAGES, getLanguage, languageRegistry } from './lang/index.js';
import { duplicateKey } from './lang/fr.js';
import { initVocabulary } from './screens/vocabulary.js';
import { createStudyStore } from './lib/study-storage.js';
import { createTextStore } from './lib/texts.js';
import { createBuildStore } from './lib/build-storage.js';
import { initStudy } from './screens/study.js';
import { initQuiz } from './screens/quiz.js';
import { initProgress } from './screens/progress.js';
import { initBackup } from './screens/backup.js';
import { initLearn } from './screens/learn.js';
import { initPractice } from './screens/practice.js';
import { createChatStore } from './lib/chat.js';
import { initChat } from './screens/chat.js';
import { createLangPrefs, initialWordsFor } from './lib/lang-prefs.js';
import { createVoiceStore } from './lib/voice-settings.js';
import { getRecognitionConstructor } from './lib/recognition.js';
import { initChatVoice } from './screens/chat-voice.js';
import { createLookupCache } from './lib/lookup-cache.js';
import { initWordCard } from './screens/word-card.js';
import { initReader } from './screens/reader.js';
import { createReaderPrefs } from './lib/reader-prefs.js';
import { initBuild } from './screens/build.js';
import { loadLessons } from './lib/lessons.js';
import { textsLoadNotice, buildLoadNotice } from './lib/messages.js';
import { languagesInUse } from './lib/in-use.js';
import { initLanguagePicker } from './screens/language-picker.js';
import { frenchOnlyRoute, renderFrenchOnly } from './screens/french-only.js';

const APP_NAME = 'App de francés';
let currentId = null;
let onChatShown = () => {}; // lo completa initChat
let onChatHidden = () => {}; // corta el micrófono al salir de Conversar
let currentParam = null; // el <id> de «#/leer/<id>»
let onReaderShown = () => {}; // lo completa initReader
let onReaderHidden = () => {}; // corta la voz al salir de Leer
let onBuildShown = () => {}; // lo completa initBuild
let onBuildHidden = () => {};
let progress = null; // lo completa initProgress
let learn = null; // lo completa initLearn
let practice = null; // lo completa initPractice
let study = null; // lo completa initStudy
let redirectedOnLoad = false; // una lección desconocida en la primera carga redirigió: ese cambio no mueve el foco
// Idiomas en uso (palabras, tarjetas o historial, más el activo): se calculan una vez, con las palabras y el estudio cargados.
// Las pantallas lo leen con getInUse(); antes de cargar, null.
let inUse = null;
const getInUse = () => inUse;

// localStorage puede no existir o estar bloqueado (p. ej. algunos modos privados):
// en ese caso cada lectura o escritura falla y la pantalla lo avisa.
function localStorageOrBlocked() {
  try {
    return window.localStorage;
  } catch {
    const blocked = () => {
      throw new Error('localStorage bloqueado');
    };
    return { getItem: blocked, setItem: blocked, removeItem: blocked };
  }
}

// Un solo almacenamiento para los almacenes y para restaurar la copia
const backend = localStorageOrBlocked();
// Idioma que se estudia en este teléfono (se elige en Progreso › Datos y copia › Ajustes)
const langPrefs = createLangPrefs(backend, { codes: languageRegistry.codes(), fallback: 'fr' });
const language = getLanguage(langPrefs.load());
// ¿La pantalla es solo de francés y el idioma activo es otro? Entonces se muestra la nota compartida
const isBlocked = (id) => frenchOnlyRoute(id, language.code);

// Muestra una pantalla, oculta las demás y marca su enlace como activo
function showScreen(id, moveFocus) {
  const blocked = isBlocked(id);
  for (const screen of SCREENS) {
    const section = document.getElementById(`screen-${screen.id}`);
    section.hidden = blocked || screen.id !== id;
  }
  const frenchOnly = document.getElementById('screen-french-only');
  frenchOnly.hidden = !blocked;

  for (const link of document.querySelectorAll('.nav-link')) {
    const linkId = resolveRoute(link.getAttribute('href'));
    if (linkId === id) link.setAttribute('aria-current', 'page');
    else if (linkId === tabFor(id)) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }

  const { title, parent } = SCREENS.find((s) => s.id === id);
  document.title = `${title} · ${APP_NAME}`;
  if (blocked) {
    const back = SCREENS.find((s) => s.id === parent);
    renderFrenchOnly(frenchOnly, { title, backHref: `#/${back.path}`, backLabel: back.title });
  }

  // El foco va al título para que el lector de pantalla anuncie dónde estás
  if (moveFocus) document.querySelector(blocked ? '#screen-french-only h1' : `#screen-${id} h1`).focus();
  const previousId = currentId;
  currentId = id;
  // Una pantalla bloqueada no arranca nada (ni voz, ni lector, ni lección); solo se apaga lo anterior
  if (blocked) {
    if (previousId === 'chat') onChatHidden();
    else if (previousId === 'reader') onReaderHidden();
    else if (previousId === 'build') onBuildHidden();
    return;
  }
  if (id === 'chat') onChatShown();
  else if (previousId === 'chat') onChatHidden();
  if (id === 'reader') onReaderShown(moveFocus);
  else if (previousId === 'reader') onReaderHidden();
  if (id === 'learn') learn?.refresh();
  if (id === 'practice') practice?.refresh();
  if (id === 'build') onBuildShown(moveFocus);
  else if (previousId === 'build') onBuildHidden();
}

function handleRoute(isFirstLoad) {
  // replace no deja la dirección vieja en el historial: Atrás no vuelve a ella
  const target = redirectFor(location.hash);
  if (target) {
    location.replace(target);
    return;
  }
  const id = resolveRoute(location.hash);
  if (id === null) {
    // Ancla normal que no es una pantalla: no cambia de pantalla
    if (currentId === null) showScreen('learn', false);
    return;
  }
  const param = routeParam(location.hash);
  const paramChanged = param !== currentParam;
  currentParam = param;
  // Tras una redirección en la primera carga todavía no hay pantalla: el foco tampoco se mueve
  const moveFocus = !isFirstLoad && currentId !== null && !redirectedOnLoad;
  redirectedOnLoad = false;
  if (id !== currentId) showScreen(id, moveFocus);
  // De la biblioteca a una historia (o de una historia a otra) la pantalla sigue siendo Leer
  else if (isBlocked(id)) return;
  else if (id === 'reader' && paramChanged) onReaderShown(true);
  // De una lección a otra (o al repaso) la pantalla sigue siendo Construir
  else if (id === 'build' && paramChanged) onBuildShown(true);
}

window.addEventListener('hashchange', () => handleRoute(false));
handleRoute(true);

const wordStore = createWordStore(backend, { initialWords: initialWordsFor(language.code, INITIAL_WORDS), languages: languageRegistry });
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

const studyStore = createStudyStore(backend);
const textStore = createTextStore(backend);
// Si falla la lectura, la app sigue (Aprende no depende de las historias) y Leer lo avisa
const textsLoaded = textStore.load().catch((error) => ({ texts: [], corruptBackupKey: null, error }));
const buildStore = createBuildStore(backend);
// Igual que las historias: si falla la lectura, Aprende sigue funcionando
const buildLoaded = buildStore.load().catch((error) => ({ corruptBackupKey: null, error }));
// Construir frases y Aprende: las lecciones vienen de data/lessons (guardadas sin conexión).
// Si el índice no se puede leer queda null: las pantallas lo avisan y Aprende sigue funcionando.
const lessonsLoaded = loadLessons({ fetch: window.fetch.bind(window), lang: 'fr' }).catch(() => null);

// Estudiar necesita las palabras ya cargadas; Quiz y Progreso, además, el estudio cargado
// (comparten el mismo almacén e historial). Progreso no espera a que Quiz compruebe la voz.
initVocabulary({
  store: wordStore,
  synth,
  language,
  languages: languageRegistry,
  getInUse,
  // Tras importar palabras, Progreso y Practica se vuelven a dibujar (pueden no existir aún)
  onWordsChanged: () => {
    progress?.refresh();
    practice?.refresh();
  },
})
  .then(() => initStudy({ wordStore, studyStore, synth, language }))
  .then((screen) => { study = screen; })
  .then(() => {
    inUse = languagesInUse({ words: wordStore.getWords(), study: studyStore.getState(), active: language.code, codes: languageRegistry.codes() });
    initLanguagePicker({ root: document, languages: LANGUAGES, active: language.code, inUse, langPrefs });
  })
  .then(() => Promise.all([
    initQuiz({ wordStore, studyStore, synth, language }),
    Promise.all([textsLoaded, buildLoaded]).then(() => {
      initBackup({ wordStore, studyStore, textStore, buildStore, backend, languages: languageRegistry });
      practice = initPractice({ wordStore, studyStore, textStore, language });
      if (currentId === 'practice') practice.refresh();
    }),
    // Aprende se dibuja por primera vez cuando ya se sabe si hay lecciones: así no muestra un plan
    // provisional que cambia un momento después. Desde aquí, null significa «no se pudieron cargar».
    Promise.all([buildLoaded, lessonsLoaded]).then(([, lessons]) => {
      learn = initLearn({ wordStore, studyStore, buildStore, getLessons: () => lessons, language });
      if (currentId === 'learn') learn.refresh();
      // Progreso también espera a las lecciones: así no pinta un objetivo provisional
      return initProgress({ wordStore, studyStore, buildStore, getLessons: () => lessons, language, getInUse }).then((screen) => { progress = screen; });
    }),
  ]));
// Al volver a la app pasado el día, Aprende, Progreso, Practica y el resumen de Estudiar se recalculan (Aprende solo si cambió el día)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (currentId === 'learn') learn?.refreshIfNewDay();
  if (currentId === 'progress') progress?.refresh(); // el día puede haber cambiado
  if (currentId === 'practice') practice?.refresh(); // las cifras de hoy pueden haber cambiado
  if (currentId === 'study') study?.refreshSummary(); // solo redibuja el resumen; con una tarjeta en pantalla no toca nada
});

// Conversar no depende del estudio. Las palabras ya están en memoria: store.load() de Vocabulario no espera nada.
const isOnline = () => navigator.onLine;
const voiceStore = createVoiceStore(backend);
const chatStore = createChatStore(backend);
// Tarjeta de las palabras de Claude: consulta (con caché), escuchar y guardar en el vocabulario
const wordCard = initWordCard({
  wordStore,
  // La consulta de palabras solo existe en francés: la caché usa su clave de duplicadas
  cache: createLookupCache(backend, { wordKey: duplicateKey }),
  fetch: window.fetch.bind(window),
  isOnline,
  hostname: location.hostname,
  getCode: () => chatStore.loadCode(),
  synth,
  beforeSpeak: () => voice.stop(), // voice se crea más abajo; solo se usa al tocar una palabra
});
const chat = initChat({
  store: chatStore,
  fetch: window.fetch.bind(window),
  isOnline,
  hostname: location.hostname,
  synth,
  voiceStore,
  wordCard,
});
// Micrófono: solo si el navegador reconoce voz; enviar lo detiene
const voice = initChatVoice({
  field: document.querySelector('#chat-message'),
  Recognition: getRecognitionConstructor(window),
  isOnline,
  voiceStore,
  showNotice: chat.showNotice,
  clearNotice: chat.clearNotice,
  // Al empezar a escuchar se corta toda lectura en voz alta (la del chat y la de Leer)
  onListenStart: () => {
    chat.onListenStart();
    reader?.onHide();
  },
});
chat.setBeforeSend(() => voice.stop());
chat.setBeforeSpeak(() => voice.stop());
chat.setOnBusy((busy) => voice.setBusy(busy));
// Al abrir Conversar o si otra pestaña cambia el vocabulario, se vuelve a subrayar
const chatLog = document.querySelector('#chat-log');
const readerText = document.querySelector('#reader-text');
onChatShown = () => {
  chat.onShow();
  wordCard.refresh(chatLog);
};
wordStore.watchExternalChanges(window, () => {
  wordCard.refresh(chatLog);
  wordCard.refresh(readerText);
  learn?.refresh();
  practice?.refresh();
});
onChatHidden = () => voice.stop();
// Si la página queda oculta (otra app, pantalla apagada) el micrófono se corta
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') voice.stop();
});
if (currentId === 'chat' && !isBlocked('chat')) onChatShown();

// Leer: biblioteca y lector (las historias ya están en memoria tras textStore.load())
let reader = null;
textsLoaded.then((loaded) => {
  reader = initReader({
    loadNotice: textsLoadNotice(loaded),
    textStore,
    wordCard,
    prefs: createReaderPrefs(backend),
    fetch: window.fetch.bind(window),
    isOnline,
    hostname: location.hostname,
    getCode: () => chatStore.loadCode(),
    synth,
    onBeforeSpeak: () => voice.stop(), // el micrófono no debe oír la historia
  });
  onReaderShown = (moveFocus) => reader.onShow(routeParam(location.hash), moveFocus);
  onReaderHidden = () => reader.onHide();
  if (currentId === 'reader' && !isBlocked('reader')) onReaderShown(false);
  // Si otra pestaña cambia las historias, se vuelven a leer y Leer se redibuja
  // (una historia borrada allá te devuelve a la biblioteca)
  textStore.watchExternalChanges(window, () => {
    practice?.refresh();
    if (currentId === 'reader' && !isBlocked('reader')) onReaderShown(false);
  });
});

// Construir frases: la lección y el repaso (las lecciones se piden arriba, con los almacenes)
Promise.all([lessonsLoaded, buildLoaded]).then(([lessons, loaded]) => {
  const build = initBuild({
    loadNotice: buildLoadNotice(loaded),
    buildStore,
    studyStore,
    lessons,
    synth,
    fetch: window.fetch.bind(window),
    isOnline,
    hostname: location.hostname,
    getCode: () => chatStore.loadCode(),
  });
  onBuildShown = (moveFocus) => {
    const before = location.hash;
    build.onShow(routeParam(location.hash), moveFocus);
    // Sin foco que mover es la primera carga: si Construir redirigió, el cambio siguiente tampoco lo mueve
    if (!moveFocus && location.hash !== before) redirectedOnLoad = true;
  };
  onBuildHidden = () => build.onHide();
  if (currentId === 'build' && !isBlocked('build')) onBuildShown(false);
});
// Si otra pestaña cambia el progreso, las frases, el estudio o las palabras, Aprende se actualiza
buildStore.watchExternalChanges(window, () => {
  learn?.refresh();
  progress?.refresh();
});
studyStore.watchExternalChanges(window, () => {
  learn?.refresh();
  practice?.refresh();
});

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
