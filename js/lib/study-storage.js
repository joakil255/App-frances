// Almacén del estudio: tarjetas, historial de repasos y ajustes, en su propia clave.
// Mismas reglas que las palabras: primero se guarda y, si salió bien, cambia la memoria.
import { toStorageError } from './storage.js';
import { DIRECTION_SETTINGS, langOfDirection } from './scheduler.js';

export const STUDY_KEY = 'app-frances-study';
const SCHEMA_VERSION = 2; // dirección genérica (to-es / from-es)
export const DEFAULT_SETTINGS = Object.freeze({ algorithm: 'sm2', direction: 'to-es', newPerDay: 10, requireAccents: false });
const ALGORITHMS = ['sm2', 'leitner'];
// Ajustes v1: guardaban la dirección de la tarjeta de francés
const V1_DIRECTIONS = { 'fr-es': 'to-es', 'es-fr': 'from-es' };

// Ajustes v1 → v2: solo cambia la dirección; el resto queda igual (lo valida validateSettings)
export function migrateSettings(old) {
  return Object.hasOwn(V1_DIRECTIONS, old.direction) ? { ...old, direction: V1_DIRECTIONS[old.direction] } : { ...old };
}

// Idioma de una entrada del historial: las antiguas no lo guardan (las del quiz eran de francés)
export function langOfEntry(entry) {
  return entry.lang ?? langOfDirection(entry.direction) ?? 'fr';
}

// Devuelve { ok, errors, settings }; newPerDay puede llegar como texto del formulario.
// requireAccents (del quiz) falta en los datos guardados antes de la Etapa 4: vale false.
export function validateSettings(input) {
  const errors = {};
  if (!ALGORITHMS.includes(input.algorithm)) errors.algorithm = 'Elige un algoritmo.';
  if (!DIRECTION_SETTINGS.includes(input.direction)) errors.direction = 'Elige una dirección.';
  const text = String(input.newPerDay ?? '').trim();
  const newPerDay = Number(text);
  if (!/^\d+$/.test(text) || newPerDay > 100) errors.newPerDay = 'Escribe un número entero entre 0 y 100.';
  const requireAccents = input.requireAccents ?? false;
  if (typeof requireAccents !== 'boolean') errors.requireAccents = 'Elige si se exigen acentos.';
  const ok = Object.keys(errors).length === 0;
  return {
    ok, errors, settings: ok ? { algorithm: input.algorithm, direction: input.direction, newPerDay, requireAccents } : null,
  };
}

function isValidDoc(doc) {
  return Boolean(doc) && typeof doc.cards === 'object' && doc.cards !== null && !Array.isArray(doc.cards)
    && Array.isArray(doc.history) && Boolean(doc.settings) && validateSettings(doc.settings).ok;
}

export function createStudyStore(backend, { now = () => new Date() } = {}) {
  let state = { cards: {}, history: [], settings: { ...DEFAULT_SETTINGS } };

  function write(key, value) {
    try {
      backend.setItem(key, value);
    } catch (error) {
      throw toStorageError(error);
    }
  }

  // Guarda todo el estado en una sola escritura; si falla, la memoria no cambia
  function persist(next) {
    write(STUDY_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...next }));
    state = next;
  }

  const copy = () => ({ cards: { ...state.cards }, history: [...state.history], settings: { ...state.settings } });
  const empty = () => ({ cards: {}, history: [], settings: { ...DEFAULT_SETTINGS } });

  const store = {
    // Devuelve { cards, history, settings, corruptBackupKey, migrationError }. migrationError
    // (StorageError o null) avisa si no se pudo guardar la migración de la v1.
    async load() {
      let raw;
      try {
        raw = backend.getItem(STUDY_KEY);
      } catch (error) {
        throw toStorageError(error);
      }

      if (raw === null) {
        persist(empty());
        return { ...copy(), corruptBackupKey: null, migrationError: null };
      }

      let doc;
      try {
        doc = JSON.parse(raw);
      } catch {
        doc = null;
      }
      // La v1 (o sin versión) se migra ANTES de validar: si no, sus ajustes parecerían dañados
      const isV1 = Boolean(doc) && typeof doc === 'object' && (doc.schemaVersion ?? 1) === 1;
      if (isV1 && doc.settings && typeof doc.settings === 'object') doc = { ...doc, settings: migrateSettings(doc.settings) };

      if (!isValidDoc(doc)) {
        // Datos dañados: se copian intactos aparte y se empieza de cero
        const corruptBackupKey = `${STUDY_KEY}-corrupt-${now().toISOString()}`;
        write(corruptBackupKey, raw);
        persist(empty());
        return { ...copy(), corruptBackupKey, migrationError: null };
      }

      const next = { cards: doc.cards, history: doc.history, settings: validateSettings(doc.settings).settings };
      if (!isV1) {
        state = next;
        return { ...copy(), corruptBackupKey: null, migrationError: null };
      }

      // Migración: primero la copia intacta de la v1, después la v2. Si algo falla, lo guardado
      // sigue como estaba y la app sigue con lo migrado solo en memoria (la próxima carga reintenta).
      let migrationError = null;
      try {
        write(`${STUDY_KEY}-v1-${now().toISOString()}`, raw);
        write(STUDY_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, ...next }));
      } catch (error) {
        migrationError = error;
      }
      state = next;
      return { ...copy(), corruptBackupKey: null, migrationError };
    },

    getState() {
      return copy();
    },

    // Guarda la tarjeta repasada y su entrada del historial juntas
    async recordReview(card, entry) {
      persist({
        cards: { ...state.cards, [card.id]: card },
        history: [...state.history, entry],
        settings: state.settings,
      });
    },

    // Respuesta del quiz: solo se añade al historial (no cambia las tarjetas)
    async recordQuizAnswer(entry) {
      persist({ ...state, history: [...state.history, entry] });
    },

    // Guarda los ajustes que lleguen mezclados con los actuales (Estudiar y Quiz guardan
    // cada uno los suyos). Devuelve { ok: true } o { ok: false, errors }
    async saveSettings(input) {
      const { ok, errors, settings } = validateSettings({ ...state.settings, ...input });
      if (!ok) return { ok: false, errors };
      persist({ ...state, settings });
      return { ok: true };
    },

    // Si otra copia de la app guarda el estudio, se vuelve a leer
    watchExternalChanges(target, onChange) {
      target.addEventListener('storage', async (event) => {
        if (event.key !== STUDY_KEY && event.key !== null) return; // null = se borró todo
        await store.load();
        onChange();
      });
    },
  };
  return store;
}
