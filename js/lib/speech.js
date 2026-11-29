// Pronunciación con la voz del sistema (speechSynthesis), en francés

export const RATES = { normal: 1, slow: 0.6 };

// Forma comparable de una etiqueta de idioma: Android escribe «fr_FR» o «zh_CN-#Hans»; el estándar, «fr-FR» o
// «zh-Hans-CN». Se pasa a guiones y minúsculas, se quita «#» y se ignora la escritura (Hans, Hant…): «zh-cn».
function normalizeLang(tag) {
  return String(tag || '').toLowerCase().replace(/[_#]/g, (c) => (c === '_' ? '-' : ''))
    .split('-').filter((part) => part && !/^[a-z]{4}$/.test(part)).join('-');
}
const langOf = (voice) => normalizeLang(voice.lang);

// Elige la mejor voz del idioma (voiceLang, p. ej. «it-IT»): región exacta y local, luego región exacta,
// luego un alterno (p. ej. «cmn-CN», cuenta como exacta), luego otra región del mismo idioma.
// avoid: prefijos de «lang» que nunca se eligen (p. ej. «zh-HK» y «yue»: cantonés).
// Devuelve { voice, exact } (exact = es la región pedida) o null si no hay ninguna.
export function pickVoice(allVoices, voiceLang, { avoid = [], alternates = [] } = {}) {
  const banned = avoid.map(normalizeLang);
  const voices = allVoices.filter((v) => !banned.some((prefix) => langOf(v).startsWith(prefix)));
  const wanted = normalizeLang(voiceLang);
  const alt = alternates.map(normalizeLang);
  const exactLocal = voices.find((v) => langOf(v) === wanted && v.localService);
  const exact = exactLocal || voices.find((v) => langOf(v) === wanted)
    || voices.find((v) => alt.includes(langOf(v)));
  if (exact) return { voice: exact, exact: true };
  const bases = [wanted, ...alt].map((l) => l.split('-')[0]);
  const other = voices.find((v) => bases.some((base) => langOf(v) === base || langOf(v).startsWith(`${base}-`)));
  return other ? { voice: other, exact: false } : null;
}

export const pickFrenchVoice = (voices) => pickVoice(voices, 'fr-FR');

// Las voces pueden tardar en cargar: si la lista llega vacía, espera a «voiceschanged».
// Chrome en Android a veces lanza un primer «voiceschanged» todavía con 0 voces:
// se sigue esperando hasta que haya voces o se acabe el tiempo.
export function loadVoices(synth, timeoutMs = 2000) {
  const voices = synth.getVoices();
  if (voices.length > 0) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', onChange);
      resolve(synth.getVoices());
    };
    const onChange = () => {
      if (synth.getVoices().length > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    synth.addEventListener('voiceschanged', onChange);
  });
}

// Errores que solo significan «se cortó para leer otra cosa»: no son un problema
const NORMAL_STOPS = ['interrupted', 'canceled'];

// Lee el texto; antes corta lo que estuviera sonando.
// onStart y onEnd avisan cuando empieza y cuando termina esta frase.
// Devuelve el utterance: quien llama debe conservarlo hasta que termine (Chrome pierde onend si se recoge como basura).
// onError(código) se llama si el motor de voz del sistema falla (p. ej. «synthesis-failed»).
export function speak(synth, voice, text, rate, {
  Utterance = globalThis.SpeechSynthesisUtterance, onError = () => {}, onStart = () => {}, onEnd = () => {},
} = {}) {
  synth.cancel();
  const utterance = new Utterance(text);
  utterance.voice = voice;
  utterance.lang = voice ? String(voice.lang).replace('_', '-') : 'fr-FR';
  utterance.rate = rate;
  utterance.onstart = () => onStart();
  utterance.onend = () => onEnd();
  utterance.onerror = (event) => {
    if (!NORMAL_STOPS.includes(event.error)) onError(event.error);
  };
  synth.speak(utterance);
  return utterance;
}
