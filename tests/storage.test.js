import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWordStore, StorageError, STORAGE_KEY, wordsOfDoc } from '../js/lib/storage.js';
import { validateWord } from '../js/lib/words.js';
import { french, lemmaOf } from '../js/lang/fr.js';
import { languageRegistry } from '../js/lang/index.js';
import { fake, registryWith } from './helpers/fake-language.js';

// Imita localStorage en memoria; failWith hace que el próximo setItem lance ese error
class MemoryStorage {
  constructor(initial = {}) {
    this.data = new Map(Object.entries(initial));
    this.failWith = null;
  }
  getItem(key) {
    return this.data.has(key) ? this.data.get(key) : null;
  }
  setItem(key, value) {
    if (this.failWith) {
      const error = this.failWith;
      this.failWith = null;
      throw error;
    }
    this.data.set(key, String(value));
  }
}

const SEED = [
  {
    id: 'seed-chat', lang: 'fr', term: 'le chat', meaning: 'el gato', exampleTerm: '', exampleMeaning: '', category: 'Animales',
    needsReview: false, fields: { gender: 'm' },
  },
  {
    id: 'seed-etre', lang: 'fr', term: 'être', meaning: 'ser', exampleTerm: '', exampleMeaning: '', category: 'Verbos',
    needsReview: true, fields: { gender: null },
  },
];
const NOW = new Date('2026-11-23T10:00:00.000Z');
const LATER = new Date('2026-11-24T10:00:00.000Z');

function makeStore(backend = new MemoryStorage(), { now = () => NOW, languages = languageRegistry } = {}) {
  let n = 0;
  return createWordStore(backend, { initialWords: SEED, languages, makeId: () => `id-${++n}`, now });
}
const saved = (backend) => JSON.parse(backend.getItem(STORAGE_KEY));

test('la primera carga guarda la lista inicial con fechas', async () => {
  const backend = new MemoryStorage();
  const { words, corruptBackupKey } = await makeStore(backend).load();
  assert.equal(corruptBackupKey, null);
  assert.deepEqual(words.map((w) => w.id), ['seed-chat', 'seed-etre']);
  assert.equal(words[0].createdAt, NOW.toISOString());
  assert.equal(saved(backend).schemaVersion, 3);
  assert.equal(saved(backend).words.length, 2);
});

test('no vuelve a sembrar la lista aunque el usuario la haya vaciado', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, words: [] }) });
  const { words } = await makeStore(backend).load();
  assert.deepEqual(words, []);
});

test('si los datos guardados están dañados, los copia aparte y empieza vacía', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: '{ "words": [ roto' });
  const { words, corruptBackupKey } = await makeStore(backend).load();
  assert.deepEqual(words, []);
  assert.equal(corruptBackupKey, `app-frances-corrupt-${NOW.toISOString()}`);
  assert.equal(backend.getItem(corruptBackupKey), '{ "words": [ roto');
  assert.deepEqual(saved(backend).words, []);
});

test('un documento sin lista de palabras también cuenta como dañado', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: '{"schemaVersion":1}' });
  const { corruptBackupKey } = await makeStore(backend).load();
  assert.ok(corruptBackupKey);
});

test('saveWord crea una palabra nueva normalizada, con id y fechas', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const result = await store.saveWord({ lang: 'fr', term: ' la  maison ', meaning: 'la casa', fields: { gender: 'f' } });
  assert.equal(result.ok, true);
  assert.equal(result.word.id, 'id-1');
  assert.equal(result.word.term, 'la maison');
  assert.equal(result.word.createdAt, NOW.toISOString());
  assert.equal(saved(backend).words.length, 3);
  assert.equal(store.getWords().length, 3);
});

test('saveWord edita conservando id y fecha de creación', async () => {
  let now = NOW;
  const backend = new MemoryStorage();
  const store = makeStore(backend, { now: () => now });
  await store.load();
  now = LATER;
  const result = await store.saveWord({ ...SEED[0], meaning: 'el gato (animal)' }, 'seed-chat');
  assert.equal(result.ok, true);
  assert.equal(result.word.id, 'seed-chat');
  assert.equal(result.word.createdAt, NOW.toISOString());
  assert.equal(result.word.updatedAt, LATER.toISOString());
  assert.equal(saved(backend).words.find((w) => w.id === 'seed-chat').meaning, 'el gato (animal)');
});

test('saveWord rechaza una palabra inválida o duplicada sin guardar nada', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const before = backend.getItem(STORAGE_KEY);
  const invalid = await store.saveWord({ lang: 'fr', term: '', meaning: 'algo' });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.errors.term, 'Escribe la palabra en francés.');
  const duplicate = await store.saveWord({ lang: 'fr', term: 'Le Chat', meaning: 'gato', fields: { gender: 'm' } });
  assert.equal(duplicate.ok, false);
  assert.equal(backend.getItem(STORAGE_KEY), before);
});

test('deleteWord borra la palabra', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  await store.deleteWord('seed-chat');
  assert.deepEqual(saved(backend).words.map((w) => w.id), ['seed-etre']);
});

test('applyImport añade las nuevas y deja intactas las duplicadas', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const plan = {
    newWords: [{
      row: 2,
      word: {
        lang: 'fr', term: 'le pain', meaning: 'el pan', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false,
        fields: { gender: 'm' }, lemma: 'pain',
      },
    }],
    duplicates: [{ row: 3, existingId: 'seed-chat', word: { ...SEED[0], meaning: 'otro' } }],
    invalid: [],
  };
  const result = await store.applyImport(plan, { replaceDuplicates: false });
  assert.deepEqual(result, { added: 1, replaced: 0 });
  assert.equal(saved(backend).words.find((w) => w.id === 'seed-chat').meaning, 'el gato');
  assert.equal(saved(backend).words.length, 3);
});

test('applyImport con reemplazo conserva id y fecha de creación', async () => {
  let now = NOW;
  const backend = new MemoryStorage();
  const store = makeStore(backend, { now: () => now });
  await store.load();
  now = LATER;
  const plan = { newWords: [], duplicates: [{ row: 2, existingId: 'seed-chat', word: { ...SEED[0], meaning: 'el michi' } }], invalid: [] };
  const result = await store.applyImport(plan, { replaceDuplicates: true });
  assert.deepEqual(result, { added: 0, replaced: 1 });
  const word = saved(backend).words.find((w) => w.id === 'seed-chat');
  assert.equal(word.meaning, 'el michi');
  assert.equal(word.createdAt, NOW.toISOString());
  assert.equal(word.updatedAt, LATER.toISOString());
});

test('si el navegador no deja guardar, avisa con StorageError y no cambia nada', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const before = backend.getItem(STORAGE_KEY);
  backend.failWith = Object.assign(new Error('lleno'), { name: 'QuotaExceededError' });
  await assert.rejects(store.saveWord({ lang: 'fr', term: 'le pain', meaning: 'el pan', fields: { gender: 'm' } }),
    (error) => error instanceof StorageError && error.code === 'quota');
  assert.equal(store.getWords().length, 2, 'la lista en memoria no cambia');
  assert.equal(backend.getItem(STORAGE_KEY), before);
  backend.failWith = new Error('bloqueado');
  await assert.rejects(store.deleteWord('seed-chat'), (error) => error instanceof StorageError && error.code === 'unavailable');
  assert.equal(store.getWords().length, 2);
});

test('si no se puede leer el almacenamiento, load avisa con StorageError', async () => {
  const backend = { getItem() { throw new Error('SecurityError'); }, setItem() {} };
  await assert.rejects(makeStore(backend).load(), (error) => error instanceof StorageError && error.code === 'unavailable');
});

// Otra copia de la app (pestaña o app instalada) cambia los datos: el navegador avisa con «storage»
function storageEvent(key) {
  const event = new Event('storage');
  Object.defineProperty(event, 'key', { value: key });
  return event;
}

test('watchExternalChanges recarga la lista cuando otra copia de la app guarda', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const target = new EventTarget();
  let changes = 0;
  store.watchExternalChanges(target, () => { changes += 1; });

  // La otra copia añade una palabra
  const other = makeStore(backend);
  await other.load();
  await other.saveWord({ lang: 'fr', term: 'le pain', meaning: 'el pan', fields: { gender: 'm' } });

  target.dispatchEvent(storageEvent(STORAGE_KEY));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(changes, 1);
  assert.equal(store.getWords().length, 3);

  // Guardar aquí ya no borra la palabra de la otra copia
  await store.saveWord({ lang: 'fr', term: 'le lait', meaning: 'la leche', fields: { gender: 'm' } });
  assert.deepEqual(saved(backend).words.map((w) => w.term).sort(), ['le chat', 'le lait', 'le pain', 'être']);
});

test('watchExternalChanges ignora cambios de otras claves', async () => {
  const store = makeStore();
  await store.load();
  const target = new EventTarget();
  let changes = 0;
  store.watchExternalChanges(target, () => { changes += 1; });
  target.dispatchEvent(storageEvent('otra-clave'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(changes, 0);
});

// --- Etapa 10: migración desde la versión 1 (desde la Etapa 18 va directo a la versión 3) ---
const V1_WORDS = [
  {
    id: 'w-ecole', fr: "l'école", es: 'la escuela', exampleFr: 'L’école est fermée.', exampleEs: 'La escuela está cerrada.',
    category: 'Casa', gender: 'f', needsReview: false, createdAt: '2026-10-01T09:00:00.000Z', updatedAt: '2026-10-02T09:00:00.000Z',
  },
  {
    id: 'w-peu', fr: 'un peu', es: 'un poco', exampleFr: '', exampleEs: '', category: '', gender: null,
    needsReview: true, createdAt: '2026-10-03T09:00:00.000Z', updatedAt: '2026-10-03T09:00:00.000Z',
  },
];
// Texto v1 con formato propio, para comprobar que la copia es idéntica letra por letra
const V1_RAW = JSON.stringify({ schemaVersion: 1, words: V1_WORDS }, null, 2);
const V1_COPY_KEY = `app-frances-v1-${NOW.toISOString()}`;
const V2_COPY_KEY = `app-frances-v2-${NOW.toISOString()}`;
const v1Keys = (backend) => [...backend.data.keys()].filter((key) => key.startsWith('app-frances-v1-'));
const v2Keys = (backend) => [...backend.data.keys()].filter((key) => key.startsWith('app-frances-v2-'));
// Lo que debe salir de una palabra v1 o v2: campos renombrados, gender en fields y lemma recalculado
const migrated = ({ fr, es, exampleFr, exampleEs, gender, ...rest }) => ({
  ...rest, lang: 'fr', term: fr, meaning: es, exampleTerm: exampleFr, exampleMeaning: exampleEs, fields: { gender },
  lemma: lemmaOf(fr, gender),
});

// Almacenamiento que cuenta las escrituras y puede fallar en la escritura número failAt (1, 2, …)
class CountingStorage extends MemoryStorage {
  constructor(initial, failAt = null) {
    super(initial);
    this.writes = 0;
    this.failAt = failAt;
  }
  setItem(key, value) {
    this.writes += 1;
    if (this.writes === this.failAt) throw Object.assign(new Error('lleno'), { name: 'QuotaExceededError' });
    super.setItem(key, value);
  }
}

test('migra v1 a v3 sin cambiar ids ni otros campos', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: V1_RAW });
  const store = makeStore(backend);
  const result = await store.load();
  assert.equal(result.corruptBackupKey, null);
  assert.equal(result.migrationError, null);
  assert.deepEqual(result.words, V1_WORDS.map(migrated));
  assert.equal(result.words[0].lemma, 'école');
  assert.equal(result.words[1].lemma, 'un peu');
  assert.deepEqual(saved(backend), { schemaVersion: 3, words: V1_WORDS.map(migrated) });
  assert.deepEqual(store.getWords(), V1_WORDS.map(migrated));
});

test('migrar conserva también campos que la app no conoce', async () => {
  const words = [{ ...V1_WORDS[0], extra: { a: 1 } }];
  const backend = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 1, words }) });
  const result = await makeStore(backend).load();
  assert.deepEqual(result.words, words.map(migrated));
});

test('guarda la copia v1 intacta en app-frances-v1-…', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: V1_RAW });
  await makeStore(backend).load();
  assert.deepEqual(v1Keys(backend), [V1_COPY_KEY]);
  assert.equal(backend.getItem(V1_COPY_KEY), V1_RAW);
  assert.deepEqual(v2Keys(backend), [], 'una v1 no deja copia v2');
});

test('no vuelve a migrar un documento ya migrado (v3)', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: V1_RAW });
  await makeStore(backend).load();
  const afterFirst = backend.getItem(STORAGE_KEY);

  const counting = new CountingStorage(Object.fromEntries(backend.data));
  const result = await makeStore(counting, { now: () => LATER }).load();
  assert.equal(counting.writes, 0, 'no escribe nada');
  assert.equal(counting.getItem(STORAGE_KEY), afterFirst);
  assert.deepEqual(v1Keys(counting), [V1_COPY_KEY], 'no hace otra copia v1');
  assert.equal(result.migrationError, null);
  assert.deepEqual(result.words, V1_WORDS.map(migrated));
});

test('migra 1000 palabras', async () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({
    id: `w${i}`, fr: i % 2 ? `le mot${i}` : `mot${i} é`, es: `palabra ${i}`, exampleFr: '', exampleEs: '', category: `c${i % 10}`,
    gender: i % 2 ? 'm' : null, needsReview: false, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
  }));
  const raw = JSON.stringify({ schemaVersion: 1, words: many });
  const backend = new MemoryStorage({ [STORAGE_KEY]: raw });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.equal(result.words.length, 1000);
  assert.deepEqual(saved(backend).words, many.map(migrated));
  assert.equal(saved(backend).words[1].lemma, 'mot1');
  assert.equal(saved(backend).words[2].lemma, 'mot2 é');
  assert.equal(backend.getItem(V1_COPY_KEY), raw);
});

test('si guardar falla, lo guardado sigue en v1 y load devuelve las palabras migradas y migrationError', async () => {
  // Falla la copia v1: no se intenta guardar la versión nueva
  const first = new CountingStorage({ [STORAGE_KEY]: V1_RAW }, 1);
  const store = makeStore(first);
  const result = await store.load();
  assert.ok(result.migrationError instanceof StorageError);
  assert.equal(result.migrationError.code, 'quota');
  assert.equal(result.corruptBackupKey, null);
  assert.deepEqual(result.words, V1_WORDS.map(migrated));
  assert.deepEqual(store.getWords(), V1_WORDS.map(migrated));
  assert.equal(first.writes, 1, 'no intenta más escrituras');
  assert.equal(first.getItem(STORAGE_KEY), V1_RAW);
  assert.deepEqual(v1Keys(first), []);

  // Falla guardar la versión nueva: lo guardado sigue siendo la v1 (la copia extra no molesta)
  const second = new CountingStorage({ [STORAGE_KEY]: V1_RAW }, 2);
  const other = await makeStore(second).load();
  assert.ok(other.migrationError instanceof StorageError);
  assert.equal(other.migrationError.code, 'quota');
  assert.deepEqual(other.words, V1_WORDS.map(migrated));
  assert.equal(second.getItem(STORAGE_KEY), V1_RAW);
  assert.equal(second.getItem(V1_COPY_KEY), V1_RAW);
});

test('un documento sin schemaVersion se trata como v1', async () => {
  const raw = JSON.stringify({ words: V1_WORDS });
  const backend = new MemoryStorage({ [STORAGE_KEY]: raw });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.deepEqual(result.words, V1_WORDS.map(migrated));
  assert.deepEqual(saved(backend), { schemaVersion: 3, words: V1_WORDS.map(migrated) });
  assert.equal(backend.getItem(V1_COPY_KEY), raw);
});

test('la lista inicial se siembra en v3', async () => {
  const backend = new MemoryStorage();
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.equal(saved(backend).schemaVersion, 3);
  for (const word of saved(backend).words) {
    assert.equal(word.lang, 'fr', word.id);
    assert.equal(word.lemma, lemmaOf(word.term, word.fields.gender), word.id);
  }
  assert.equal(saved(backend).words[0].lemma, 'chat');
  assert.deepEqual(result.words, saved(backend).words);
  assert.deepEqual(v1Keys(backend), [], 'sembrar no hace copia v1');
  assert.deepEqual(v2Keys(backend), [], 'sembrar no hace copia v2');
});

test('saveWord guarda lang y lemma, y los recalcula al editar', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const created = await store.saveWord({ lang: 'fr', term: 'L’école', meaning: 'la escuela', fields: { gender: 'f' } });
  assert.equal(created.word.lang, 'fr');
  assert.equal(created.word.lemma, 'école');
  const edited = await store.saveWord({ ...SEED[1], term: 'Manger', meaning: 'comer' }, 'seed-etre');
  assert.equal(edited.word.lemma, 'manger');
  assert.equal(saved(backend).words.find((w) => w.id === 'seed-etre').lemma, 'manger');
});

// --- Etapa 18: palabras en el esquema 3 y migración desde la versión 2 ---
const AT = '2026-10-01T09:00:00.000Z';
// Documento v2 con el mazo A1 real, como lo guardaba la app antes de la Etapa 18
function deckV2() {
  const deck = JSON.parse(readFileSync(new URL('../data/a1-deck.json', import.meta.url), 'utf8'));
  const words = deck.words.map((entry, i) => ({
    id: `deck-${i}`, ...entry, lang: 'fr', lemma: lemmaOf(entry.fr, entry.gender), createdAt: AT, updatedAt: AT,
  }));
  return { words, raw: JSON.stringify({ schemaVersion: 2, words }) };
}

test('migra a v3 el mazo A1 guardado en v2 sin perder ninguna palabra', async () => {
  const { words, raw } = deckV2();
  assert.equal(words.length, 100);
  const backend = new MemoryStorage({ [STORAGE_KEY]: raw });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.equal(result.corruptBackupKey, null);
  assert.equal(result.words.length, words.length);
  words.forEach((old, i) => {
    const word = result.words[i];
    assert.equal(word.id, old.id);
    assert.equal(word.lang, 'fr', old.id);
    assert.equal(word.term, old.fr, old.id);
    assert.equal(word.meaning, old.es, old.id);
    assert.equal(word.exampleTerm, old.exampleFr, old.id);
    assert.equal(word.exampleMeaning, old.exampleEs, old.id);
    assert.equal(word.category, old.category, old.id);
    assert.equal(word.needsReview, old.needsReview, old.id);
    assert.deepEqual(word.fields, { gender: old.gender }, old.id);
    assert.equal(word.lemma, old.lemma, old.id);
    assert.equal(word.createdAt, old.createdAt, old.id);
    assert.equal(word.updatedAt, old.updatedAt, old.id);
  });
  assert.equal(saved(backend).schemaVersion, 3);
  assert.deepEqual(saved(backend).words, result.words);
  assert.deepEqual(v2Keys(backend), [V2_COPY_KEY]);
  assert.equal(backend.getItem(V2_COPY_KEY), raw, 'la copia v2 es idéntica al texto original');
  assert.deepEqual(v1Keys(backend), []);

  // Una segunda carga no migra ni copia otra vez
  const counting = new CountingStorage(Object.fromEntries(backend.data));
  const again = await makeStore(counting, { now: () => LATER }).load();
  assert.equal(counting.writes, 0);
  assert.deepEqual(v2Keys(counting), [V2_COPY_KEY]);
  assert.deepEqual(again.words, result.words);
});

test('si falla guardar la migración v2, lo guardado sigue en v2 y en memoria ya hay v3', async () => {
  const { words, raw } = deckV2();
  for (const failAt of [1, 2]) {
    const backend = new CountingStorage({ [STORAGE_KEY]: raw }, failAt);
    const store = makeStore(backend);
    const result = await store.load();
    assert.ok(result.migrationError instanceof StorageError, `falla la escritura ${failAt}`);
    assert.equal(result.migrationError.code, 'quota');
    assert.equal(backend.getItem(STORAGE_KEY), raw, 'lo guardado sigue en v2');
    assert.equal(result.words.length, words.length);
    assert.equal(result.words[0].term, words[0].fr, 'en memoria ya está en v3');
    assert.equal(result.words[0].fr, undefined);
    assert.deepEqual(store.getWords(), result.words);
  }
});

test('las palabras v2 con campos ausentes migran a vacío, false y null y siguen siendo válidas', async () => {
  const words = [
    { id: 'a', fr: 'bonjour', es: 'hola', lang: 'fr', lemma: 'bonjour', createdAt: AT, updatedAt: AT },
    { id: 'b', fr: 'merci', es: 'gracias', gender: null, category: 'Saludos', createdAt: AT, updatedAt: AT },
  ];
  const backend = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 2, words }) });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  for (const word of result.words) {
    assert.equal(word.exampleTerm, '', word.id);
    assert.equal(word.exampleMeaning, '', word.id);
    assert.equal(word.needsReview, false, word.id);
    assert.equal(word.fields.gender, null, word.id);
    assert.equal(validateWord(word, { language: french }).ok, true, word.id);
  }
  assert.equal(result.words[0].category, '');
  assert.equal(result.words[1].lemma, 'merci');
});

// Una pestaña con la app vieja puede volver a guardar palabras v3 con schemaVersion 2
const V3_WORD = {
  id: 'v3-chat', lang: 'fr', term: 'le chat', meaning: 'el gato', exampleTerm: 'Le chat dort.', exampleMeaning: 'El gato duerme.',
  category: 'Animales', needsReview: true, lemma: 'chat', fields: { gender: 'm' }, createdAt: AT, updatedAt: AT,
};

test('un documento v2 con palabras que ya son v3 no pierde ningún texto', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 2, words: [V3_WORD] }) });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.deepEqual(result.words, [V3_WORD]);
  assert.deepEqual(saved(backend), { schemaVersion: 3, words: [V3_WORD] });
});

test('un documento v2 que mezcla una palabra v2 y una v3 migra las dos bien', async () => {
  const old = {
    id: 'v2-ecole', fr: "l'école", es: 'la escuela', exampleFr: '', exampleEs: '', category: 'Casa', gender: 'f',
    needsReview: false, lang: 'fr', lemma: 'école', createdAt: AT, updatedAt: AT,
  };
  const backend = new MemoryStorage({ [STORAGE_KEY]: JSON.stringify({ schemaVersion: 2, words: [old, V3_WORD] }) });
  const result = await makeStore(backend).load();
  assert.equal(result.migrationError, null);
  assert.deepEqual(result.words, [migrated(old), V3_WORD]);
  assert.deepEqual(saved(backend).words, [migrated(old), V3_WORD]);
});

test('las duplicadas son por idioma', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend, { languages: registryWith(french, fake) });
  await store.load(); // la lista inicial ya tiene «le chat» en francés
  const other = await store.saveWord({ lang: 'xx', term: 'le chat', meaning: 'el gato' });
  assert.equal(other.ok, true);
  assert.equal(other.word.lang, 'xx');
  assert.equal(other.word.lemma, fake.lemmaOf('le chat', {}));
  const repeated = await store.saveWord({ lang: 'xx', term: 'Le Chat', meaning: 'el gato' });
  assert.equal(repeated.ok, false);
  assert.match(repeated.errors.term, /ya está en tu lista/);
  assert.equal(saved(backend).words.length, 3);
});

test('saveWord rechaza un idioma que la app no tiene', async () => {
  const store = makeStore();
  await store.load();
  const result = await store.saveWord({ lang: 'zz', term: 'hallo', meaning: 'hola' });
  assert.equal(result.ok, false);
  assert.equal(result.errors.lang, 'Idioma no admitido.');
});

test('editar una palabra que ya no está avisa con la clave term', async () => {
  const store = makeStore();
  await store.load();
  const result = await store.saveWord({ lang: 'fr', term: 'le pain', meaning: 'el pan', fields: { gender: 'm' } }, 'no-existe');
  assert.deepEqual(result, { ok: false, errors: { term: 'Esta palabra ya no está en tu lista.' } });
});

test('wordsOfDoc convierte un documento v1 o v2 al esquema 3 sin guardar nada, y deja igual uno v3', () => {
  const old = { id: 'w1', fr: "l'école", es: 'la escuela', gender: 'f', createdAt: 'c', updatedAt: 'u' };
  for (const schemaVersion of [undefined, 1, 2]) {
    const read = wordsOfDoc({ schemaVersion, words: [old] }, languageRegistry);
    assert.equal(read.legacy, true);
    assert.equal(read.version, schemaVersion ?? 1);
    assert.equal(read.words[0].term, "l'école");
    assert.deepEqual(read.words[0].fields, { gender: 'f' });
    assert.equal(read.words[0].lemma, lemmaOf("l'école", 'f'));
  }
  const current = [{ id: 'x1', lang: 'xx', term: 'Kato', meaning: 'el gato', fields: {}, lemma: 'kato' }];
  const read = wordsOfDoc({ schemaVersion: 3, words: current }, registryWith(french, fake));
  assert.deepEqual(read, { version: 3, legacy: false, words: current });
  assert.throws(() => wordsOfDoc({ schemaVersion: 3 }, languageRegistry));
  assert.throws(() => wordsOfDoc(null, languageRegistry));
});
