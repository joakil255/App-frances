// Copia de seguridad completa: palabras, historias, frases, tarjetas (estado de repaso), historial y ajustes.
// readBackup lo valida todo antes de devolver nada; restoreBackup nunca deja datos a medias.
// Restaurar reemplaza solo los idiomas que trae la copia: los demás se conservan.
// El historial solo tiene que ser una lista: Progreso ya ignora las respuestas raras, y exigir
// más podría dejar sin restaurar una copia hecha por la propia app.
import { validateWord, fromLegacyWord } from './words.js';
import { STORAGE_KEY, toStorageError, wordsOfDoc } from './storage.js';
import { STUDY_KEY, validateSettings, migrateSettings, toStoredSettings, langOfEntry } from './study-storage.js';
import { cardIdOf, langOfDirection } from './scheduler.js';
import { TEXTS_KEY, validateText } from './texts.js';
import { BUILD_KEY, validateBuildDoc, migrateBuildDoc } from './build-storage.js';

export const BACKUP_FORMAT = 'app-frances-copia';
export const BACKUP_VERSION = 7;
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const WORDS_FORMAT = 'app-frances-vocabulario';
const SCHEMA_VERSION = 3; // palabras guardadas con term, meaning y fields
const STUDY_SCHEMA_VERSION = 1; // la dirección se guarda como 'fr-es' / 'es-fr' (ver study-storage.js)
const TEXTS_SCHEMA_VERSION = 1;
const BUILD_SCHEMA_VERSION = 2; // con lastPractice

// Direcciones de las tarjetas en las copias v1 a v6, que son todas de francés
const LEGACY_DIRECTIONS = ['fr-es', 'es-fr'];

export const BACKUP_ERRORS = Object.freeze({
  notUtf8: 'El archivo no está en UTF-8.',
  unreadable: 'El archivo no se puede leer.',
  wordList: 'Este archivo es una lista de palabras: impórtalo en Palabras con «Importar».',
  notBackup: 'Este archivo no es una copia de seguridad de la app.',
  newer: 'La copia es de una versión más nueva de la app. Actualiza la app y vuelve a intentarlo.',
  damaged: 'La copia está incompleta o dañada.',
  unknownLang: 'La copia tiene un idioma que esta versión de la app no conoce. Actualiza la app y vuelve a intentarlo.',
  idClash: 'La copia tiene palabras que chocan con las de otro idioma. No se cambió nada.',
});

// Restaurar se detuvo antes de escribir: una palabra de la copia tiene el id de una que se conserva
export class BackupConflictError extends Error {
  constructor() {
    super(BACKUP_ERRORS.idClash);
    this.name = 'BackupConflictError';
  }
}

const pad = (n) => String(n).padStart(2, '0');
const isText = (value) => typeof value === 'string' && value.length > 0;
const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isDateOrNull = (value) => value === null || isDate(value);
const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isCount = (value) => Number.isInteger(value) && value >= 0;
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// Idiomas con datos: los de las palabras, las tarjetas y el historial, en orden alfabético
export function langsOf({ words, study }) {
  const found = new Set();
  for (const word of words) if (typeof word?.lang === 'string') found.add(word.lang);
  for (const card of Object.values(study.cards)) {
    const lang = langOfDirection(card?.direction);
    if (lang) found.add(lang);
  }
  for (const entry of study.history) {
    const lang = langOfEntry(entry);
    if (typeof lang === 'string') found.add(lang);
  }
  return [...found].sort();
}

// Las palabras van en el esquema 3, con su idioma. Los ajustes, como se guardan ('fr-es' / 'es-fr')
export function buildBackup({ words, study, texts = [], build = { progress: {}, cards: {} }, now }) {
  const { cards, history, settings } = study;
  const data = { format: BACKUP_FORMAT, version: BACKUP_VERSION, createdAt: now.toISOString(), words, study: { cards, history, settings: toStoredSettings(settings) }, texts, build: { progress: build.progress, cards: build.cards } };
  // El carácter de reemplazo se escribe como escape JSON: es el mismo texto al leerlo, y así
  // readBackup no lo confunde con un archivo mal codificado
  return `${JSON.stringify(data, null, 2).replace(/\uFFFD/g, '\\ufffd')}\n`;
}

export function backupFileName(now) {
  return `copia-frances-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

// words ya en el esquema 3. Cada una se valida con su idioma; las duplicadas se buscan por idioma.
function validWords(words, languages) {
  const ids = new Set();
  const keys = new Set();
  for (const word of words) {
    if (!isObject(word) || !isText(word.id) || ids.has(word.id)) return false;
    if (typeof word.createdAt !== 'string' || typeof word.updatedAt !== 'string') return false;
    const language = languages.get(word.lang);
    if (!language || !validateWord(word, { language }).ok) return false;
    // El código del idioma no lleva «:», así que la clave no se confunde entre idiomas
    const key = `${word.lang}:${language.duplicateKey(word.term, word.fields)}`;
    if (keys.has(key)) return false;
    ids.add(word.id);
    keys.add(key);
  }
  return true;
}

function validCard(card, key, validDirection) {
  if (!isObject(card) || card.id !== key || !isText(card.wordId) || !validDirection(card.direction)) return false;
  if (card.id !== cardIdOf(card.wordId, card.direction)) return false;
  if (!isDateOrNull(card.introducedOn)) return false;
  if (card.lastReviewedAt !== null && typeof card.lastReviewedAt !== 'string') return false;
  const { sm2, leitner } = card;
  // Números que el programador de repasos puede usar: enteros no negativos y facilidad de 1,3 a 3,0
  if (!isObject(sm2) || !['reps', 'interval', 'lapses'].every((k) => isCount(sm2[k])) || !isDateOrNull(sm2.due)) return false;
  if (!isNumber(sm2.ease) || sm2.ease < 1.3 || sm2.ease > 3) return false;
  return isObject(leitner) && Number.isInteger(leitner.box) && leitner.box >= 0 && leitner.box <= 5 && isDateOrNull(leitner.due);
}

// Ajustes de la copia como se usan en memoria: las copias guardan 'fr-es' o 'es-fr'
const currentSettings = (settings) => validateSettings(migrateSettings(settings));

const isStudyShape = (study) => isObject(study) && isObject(study.cards) && Array.isArray(study.history);

function validStudy(study, validDirection) {
  if (!isStudyShape(study)) return false;
  if (!isObject(study.settings) || !currentSettings(study.settings).ok) return false;
  return Object.entries(study.cards).every(([key, card]) => validCard(card, key, validDirection));
}

function validTexts(texts) {
  if (!Array.isArray(texts)) return false;
  const ids = new Set();
  for (const text of texts) {
    if (!isObject(text) || !isText(text.id) || ids.has(text.id) || !validateText(text).ok) return false;
    ids.add(text.id);
  }
  return true;
}

const failed = (fatal) => ({ fatal, backup: null, summary: null });

// languages = { get(code), codes() }: el registro de idiomas (js/lang)
export function readBackup(text, languages) {
  if (text.includes('\uFFFD')) return failed(BACKUP_ERRORS.notUtf8);
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return failed(BACKUP_ERRORS.unreadable);
  }
  if (isObject(data) && data.format === WORDS_FORMAT) return failed(BACKUP_ERRORS.wordList);
  if (!isObject(data) || data.format !== BACKUP_FORMAT) return failed(BACKUP_ERRORS.notBackup);
  if (isNumber(data.version) && data.version > BACKUP_VERSION) return failed(BACKUP_ERRORS.newer);
  // Se leen la versión 1 (sin lang ni lemma), la 2 (sin historias), la 3 (sin frases), la 4 (frases v1),
  // la 5 (sin traducciones), la 6 (palabras con los nombres de antes, todo en francés) y la 7
  if (![1, 2, 3, 4, 5, 6, BACKUP_VERSION].includes(data.version) || !Array.isArray(data.words) || !isStudyShape(data.study)) {
    return failed(BACKUP_ERRORS.damaged);
  }
  const legacy = data.version < BACKUP_VERSION;
  // Hasta la v6 todo es de francés y las palabras llevan fr, es, …: se pasan al esquema 3
  const words = legacy ? data.words.map((word) => (isObject(word) ? fromLegacyWord(word) : word)) : data.words;
  const langs = legacy ? ['fr'] : langsOf({ words, study: data.study });
  if (langs.some((code) => !languages.get(code))) return failed(BACKUP_ERRORS.unknownLang);
  const validDirection = legacy ? (direction) => LEGACY_DIRECTIONS.includes(direction)
    : (direction) => Boolean(languages.get(langOfDirection(direction)));
  if (typeof data.createdAt !== 'string' || Number.isNaN(Date.parse(data.createdAt))
    || (legacy && words.some((word) => word?.lang !== 'fr'))
    || !validWords(words, languages) || !validStudy(data.study, validDirection)
    || (data.version >= 3 && !validTexts(data.texts)) || (data.version >= 4 && !validateBuildDoc(data.build))) {
    return failed(BACKUP_ERRORS.damaged);
  }
  const { cards, history } = data.study;
  const { settings } = currentSettings(data.study.settings);
  const texts = data.version >= 3 ? data.texts : null; // null = la copia no traía historias
  // null = sin frases; las de una v4 se pasan a la versión 2 (no cambia ningún dato)
  const buildDoc = data.version === 4 ? migrateBuildDoc(data.build) : data.build;
  const build = data.version >= 4 ? { progress: buildDoc.progress, cards: buildDoc.cards } : null;
  // El lemma se recalcula siempre con su idioma: no se confía en lo que traiga el archivo
  const withLemma = (word) => ({ ...word, lemma: languages.get(word.lang).lemmaOf(word.term, word.fields) });
  return {
    fatal: null,
    backup: { words: words.map(withLemma), study: { cards, history, settings }, texts, build, createdAt: data.createdAt, langs },
    summary: {
      words: data.words.length, cards: Object.keys(cards).length, answers: history.length, createdAt: data.createdAt,
      ...(texts ? { texts: texts.length } : {}),
    },
  };
}

// Junta lo guardado con la copia: se conservan las palabras, tarjetas e historial de los idiomas que
// la copia no trae, y se agrega todo lo de la copia. Los ajustes vienen de la copia.
// Devuelve { ok: true, words, study } o { ok: false, reason: 'idClash' } si un id se repite.
export function mergeBackup(current, backup) {
  const replaced = new Set(backup.langs);
  // Lo que no es una palabra (un null en lo guardado) no se conserva
  const keptWords = current.words.filter((word) => isObject(word) && !replaced.has(word.lang));
  const keptIds = new Set(keptWords.map((word) => word.id));
  if (backup.words.some((word) => keptIds.has(word.id))) return { ok: false, reason: 'idClash' };
  const keptCards = Object.entries(current.study.cards).filter(([, card]) => !replaced.has(langOfDirection(card?.direction)));
  const keptHistory = current.study.history.filter((entry) => !replaced.has(langOfEntry(entry)));
  return {
    ok: true,
    words: [...keptWords, ...backup.words],
    study: {
      cards: { ...Object.fromEntries(keptCards), ...backup.study.cards },
      history: [...keptHistory, ...backup.study.history],
      settings: backup.study.settings,
    },
  };
}

// Lo guardado ahora, como lo lee la app: las palabras v1 o v2 se convierten al esquema 3.
// Lo que no se puede leer cuenta como vacío (restaurar lo reemplaza, como antes).
function storedData(rawWords, rawStudy, languages) {
  let words = [];
  try {
    words = wordsOfDoc(JSON.parse(rawWords), languages).words;
  } catch {
    // sin palabras guardadas o dañadas
  }
  let study = null;
  try {
    study = JSON.parse(rawStudy);
  } catch {
    // sin estudio guardado o dañado
  }
  // Las tarjetas y el historial son iguales en todas las versiones del estudio; los ajustes no se usan
  const { cards, history } = isStudyShape(study) ? study : { cards: {}, history: [] };
  return { words, study: { cards, history } };
}

// Escribe palabras, progreso, historias y frases; si una escritura falla, deja las claves como estaban.
// Solo se reemplazan los idiomas que trae la copia (backup.langs). Una copia sin historias o sin
// frases (null) no toca las que hay guardadas. Lanza StorageError o, sin escribir nada, BackupConflictError.
export function restoreBackup(backend, backup, languages) {
  const { texts, build } = backup;
  const keys = [STORAGE_KEY, STUDY_KEY, ...(texts ? [TEXTS_KEY] : []), ...(build ? [BUILD_KEY] : [])];
  let previous;
  try {
    previous = new Map(keys.map((key) => [key, backend.getItem(key)]));
  } catch (error) {
    throw toStorageError(error);
  }
  const merged = mergeBackup(storedData(previous.get(STORAGE_KEY), previous.get(STUDY_KEY), languages), backup);
  if (!merged.ok) throw new BackupConflictError();
  const { words, study } = merged;
  // El estudio se guarda como lo lee la versión anterior de la app: schemaVersion 1 y 'fr-es' / 'es-fr'
  const writes = [
    [STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, words })],
    [STUDY_KEY, JSON.stringify({ schemaVersion: STUDY_SCHEMA_VERSION, ...study, settings: toStoredSettings(study.settings) })],
  ];
  if (texts) writes.push([TEXTS_KEY, JSON.stringify({ schemaVersion: TEXTS_SCHEMA_VERSION, texts })]);
  if (build) writes.push([BUILD_KEY, JSON.stringify({ schemaVersion: BUILD_SCHEMA_VERSION, progress: build.progress, cards: build.cards })]);
  const done = [];
  for (const [key, value] of writes) {
    try {
      backend.setItem(key, value);
      done.push(key);
    } catch (error) {
      for (const written of done) {
        try {
          if (previous.get(written) === null) backend.removeItem(written);
          else backend.setItem(written, previous.get(written));
        } catch {
          // si ni siquiera se puede volver atrás, se informa del error original
        }
      }
      throw toStorageError(error);
    }
  }
}

// «Francés», «Francés y Prueba», «Francés, Prueba y Otra»
function joinNames(codes, languages) {
  const names = codes.map((code) => languages.get(code)?.name ?? code);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names.join('');
}

// Texto de la ventana de restaurar: dice con exactitud qué se reemplaza.
// keptLangs: idiomas guardados que la copia no trae. Si no hay ninguno, el texto es el de siempre.
export function restoreWarning({ texts, build, langs = [], keptLangs = [], languages }) {
  let replaced;
  if (build) replaced = 'Se reemplazarán tus palabras, tu progreso, tus historias y tus frases.';
  else if (texts) replaced = 'Se reemplazarán tus palabras, tu progreso y tus historias (esta copia no trae tus frases: las tuyas se mantienen).';
  else replaced = 'Se reemplazarán tus palabras y tu progreso (esta copia no trae historias ni frases: las tuyas se mantienen).';
  let byLang = '';
  if (keptLangs.length > 0) {
    const names = langs.length > 0 ? joinNames(langs, languages) : 'ninguno';
    byLang = ` Idiomas que se reemplazan: ${names}. ${joinNames(keptLangs, languages)} no se ${keptLangs.length === 1 ? 'toca' : 'tocan'}.`;
  }
  return `${replaced}${byLang} No se puede deshacer. Si quieres conservarlos, guarda antes una copia.`;
}
