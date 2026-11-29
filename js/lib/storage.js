// Capa de datos de las palabras. Hoy guarda en localStorage; todas las funciones
// devuelven promesas, como haría IndexedDB, para poder cambiarlo sin tocar el resto.
// Regla: primero se guarda y, solo si salió bien, cambia la lista en memoria.
import { validateWord, fromLegacyWord } from './words.js';

export const STORAGE_KEY = 'app-frances';
const SCHEMA_VERSION = 3; // palabras con term, meaning y fields

export class StorageError extends Error {
  // code: 'quota' (no hay espacio) o 'unavailable' (el navegador no deja leer o guardar)
  constructor(code, cause) {
    super(code === 'quota' ? 'No hay espacio para guardar.' : 'No se puede usar el almacenamiento.');
    this.name = 'StorageError';
    this.code = code;
    this.cause = cause;
  }
}

export function toStorageError(error) {
  const isQuota = error && (error.name === 'QuotaExceededError' || error.code === 22);
  return new StorageError(isQuota ? 'quota' : 'unavailable', error);
}

// La forma base se recalcula siempre con las reglas del idioma de la palabra
export function withLemma(word, languages) {
  const language = languages.get(word.lang);
  return language ? { ...word, lemma: language.lemmaOf(word.term, word.fields) } : word;
}

// Documento de palabras ya leído → { version, legacy, words } con las palabras en el esquema 3.
// Las versiones 1 (o sin versión) y 2 se convierten (fr → term, …) y se recalcula lemma. No guarda nada.
// Lanza un error si el documento no tiene lista de palabras o una palabra no se puede convertir.
export function wordsOfDoc(doc, languages) {
  if (!doc || !Array.isArray(doc.words)) throw new Error('sin lista de palabras');
  const version = doc.schemaVersion ?? 1;
  const legacy = version === 1 || version === 2;
  return { version, legacy, words: legacy ? doc.words.map((word) => withLemma(fromLegacyWord(word), languages)) : doc.words };
}

// languages = { get(code), codes() }: el registro de idiomas (js/lang)
export function createWordStore(backend, { initialWords, languages, makeId = () => crypto.randomUUID(), now = () => new Date() }) {
  let words = [];

  function write(key, value) {
    try {
      backend.setItem(key, value);
    } catch (error) {
      throw toStorageError(error);
    }
  }

  // Guarda la lista completa; si falla, la lista en memoria no cambia
  function persist(nextWords) {
    write(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, words: nextWords }));
    words = nextWords;
  }

  const store = {
    // Devuelve { words, corruptBackupKey, migrationError }. corruptBackupKey indica dónde se copiaron
    // datos dañados; migrationError (StorageError o null) avisa si no se pudo guardar la migración.
    async load() {
      let raw;
      try {
        raw = backend.getItem(STORAGE_KEY);
      } catch (error) {
        throw toStorageError(error);
      }

      if (raw === null) {
        const stamp = now().toISOString();
        persist(initialWords.map((word) => ({ ...withLemma(word, languages), createdAt: stamp, updatedAt: stamp })));
        return { words: [...words], corruptBackupKey: null, migrationError: null };
      }

      let read;
      try {
        read = wordsOfDoc(JSON.parse(raw), languages);
      } catch {
        // Datos dañados: se copian intactos aparte y se empieza con la lista vacía
        const corruptBackupKey = `${STORAGE_KEY}-corrupt-${now().toISOString()}`;
        write(corruptBackupKey, raw);
        persist([]);
        return { words: [], corruptBackupKey, migrationError: null };
      }

      const { version, legacy, words: loaded } = read;
      if (!legacy) {
        words = loaded;
        return { words: [...words], corruptBackupKey: null, migrationError: null };
      }

      // Migración: primero la copia intacta de la versión vieja, después la v3. Si algo falla, no se
      // escribe nada más, lo guardado sigue como estaba y la app sigue con las palabras migradas solo en memoria.
      let migrationError = null;
      try {
        write(`${STORAGE_KEY}-v${version}-${now().toISOString()}`, raw);
        write(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, words: loaded }));
      } catch (error) {
        migrationError = error;
      }
      words = loaded;
      return { words: [...words], corruptBackupKey: null, migrationError };
    },

    getWords() {
      return [...words];
    },

    // Crea (id = null) o edita una palabra. Devuelve { ok: true, word } o { ok: false, errors }.
    async saveWord(input, id = null) {
      // Al editar sin lang, la palabra sigue en su idioma
      const code = input.lang ?? words.find((w) => w.id === id)?.lang;
      const language = languages.get(code);
      const { ok, errors, word } = validateWord(input, { language, existingWords: words, ownId: id });
      if (!ok) return { ok: false, errors };

      const stamp = now().toISOString();
      if (id === null) {
        const created = { id: makeId(), ...word, createdAt: stamp, updatedAt: stamp };
        persist([...words, created]);
        return { ok: true, word: created };
      }

      const existing = words.find((w) => w.id === id);
      if (!existing) return { ok: false, errors: { term: 'Esta palabra ya no está en tu lista.' } };
      const updated = { ...existing, ...word, updatedAt: stamp };
      persist(words.map((w) => (w.id === id ? updated : w)));
      return { ok: true, word: updated };
    },

    async deleteWord(id) {
      persist(words.filter((w) => w.id !== id));
    },

    // Aplica un plan de planImport. Las duplicadas solo se tocan con replaceDuplicates.
    async applyImport(plan, { replaceDuplicates }) {
      const stamp = now().toISOString();
      const added = plan.newWords.map(({ word }) => ({ id: makeId(), ...word, createdAt: stamp, updatedAt: stamp }));
      let next = [...words, ...added];
      let replaced = 0;

      if (replaceDuplicates) {
        const byId = new Map(plan.duplicates.map((d) => [d.existingId, d.word]));
        next = next.map((w) => {
          if (!byId.has(w.id)) return w;
          replaced += 1;
          return { ...w, ...byId.get(w.id), updatedAt: stamp };
        });
      }

      persist(next);
      return { added: added.length, replaced };
    },

    // Si otra copia de la app (otra pestaña o la app instalada) guarda cambios, el navegador
    // lanza «storage» en esta: se vuelve a leer para no borrar lo que hizo la otra al guardar.
    watchExternalChanges(target, onChange) {
      target.addEventListener('storage', async (event) => {
        if (event.key !== STORAGE_KEY && event.key !== null) return; // null = se borró todo
        await store.load();
        onChange();
      });
    },
  };
  return store;
}
