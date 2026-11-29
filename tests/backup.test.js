import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_FORMAT, BACKUP_VERSION, MAX_BACKUP_BYTES, BACKUP_ERRORS, BackupConflictError,
  buildBackup, backupFileName, readBackup, mergeBackup, restoreBackup, restoreWarning,
} from '../js/lib/backup.js';
import { createWordStore, StorageError, STORAGE_KEY } from '../js/lib/storage.js';
import { createStudyStore, STUDY_KEY } from '../js/lib/study-storage.js';
import { newCard, review, cardIdOf } from '../js/lib/scheduler.js';
import { buildQueue } from '../js/lib/queue.js';
import { lemmaOf, french } from '../js/lang/fr.js';
import { languageRegistry } from '../js/lang/index.js';
import { TEXTS_KEY, GENERATED_SOURCE } from '../js/lib/texts.js';
import { BUILD_KEY, createBuildStore } from '../js/lib/build-storage.js';
import { fake, registryWith } from './helpers/fake-language.js';

// localStorage en memoria; failOn hace fallar la próxima escritura de esa clave
class MemoryStorage {
  constructor(initial = {}) {
    this.data = new Map(Object.entries(initial));
    this.failOn = null;
    this.failAfter = null; // tras fallar failOn, también falla la escritura siguiente
  }
  getItem(key) { return this.data.has(key) ? this.data.get(key) : null; }
  setItem(key, value) {
    if (this.failOn === key || this.failAfter === 'now') {
      this.failAfter = this.failAfter === 'armed' ? 'now' : null;
      this.failOn = null;
      throw Object.assign(new Error('lleno'), { name: 'QuotaExceededError' });
    }
    this.data.set(key, String(value));
  }
  removeItem(key) { this.data.delete(key); }
}

const NOW = new Date('2026-11-23T10:00:00.000Z');
const TODAY = '2026-11-23';
const AT = '2026-11-23T10:00:00.000Z';
const FFFD = String.fromCodePoint(0xFFFD);

// Datos reales: palabras con acentos y <b>, 3 tarjetas (una fallada hoy), Estudiar + Quiz y ajustes cambiados
async function sampleStores(backend = new MemoryStorage(), languages = languageRegistry) {
  let n = 0;
  const wordStore = createWordStore(backend, { initialWords: [], languages, makeId: () => `w${n += 1}`, now: () => NOW });
  const studyStore = createStudyStore(backend, { now: () => NOW });
  await wordStore.load();
  await studyStore.load();
  for (const [term, meaning] of [["l'élève", 'el alumno'], ['le cœur', 'el corazón'], ['<b>gras</b>', 'grasa & <i>aceite</i>'],
    ['bonjour', 'hola']]) {
    await wordStore.saveWord({ lang: 'fr', term, meaning, exampleTerm: '', exampleMeaning: '', category: 'Prueba', fields: { gender: null }, needsReview: true });
  }
  const answers = { w1: 'good', w2: 'again', w3: 'easy' };
  for (const [wordId, answer] of Object.entries(answers)) {
    const card = review(newCard(wordId, 'fr-es'), answer, TODAY, AT);
    await studyStore.recordReview(card, {
      at: AT, date: TODAY, cardId: card.id, wordId, direction: 'fr-es', answer, algorithm: 'sm2',
    });
  }
  await studyStore.recordQuizAnswer({
    kind: 'quiz', at: AT, date: TODAY, wordId: 'w4', mode: 'write', correct: false, accentOnly: true,
  });
  assert.deepEqual(await studyStore.saveSettings({ algorithm: 'leitner', direction: 'to-es', newPerDay: 5, requireAccents: true }), { ok: true });
  return { wordStore, studyStore, backend };
}
const backupOf = ({ wordStore, studyStore }) => {
  const { cards, history, settings } = studyStore.getState();
  return buildBackup({ words: wordStore.getWords(), study: { cards, history, settings }, now: NOW });
};
// Palabra v3 → como la guardaban las copias v1 a v6 (fr, es, …, con lang y lemma)
const legacyWord = ({ term, meaning, exampleTerm, exampleMeaning, fields, ...rest }) => ({
  fr: term, es: meaning, exampleFr: exampleTerm, exampleEs: exampleMeaning, gender: fields?.gender ?? null, ...rest,
});
// Datos de una copia v7 → la misma copia como la escribía la versión anterior de la app
const asVersion = (data, version) => ({ ...data, version, words: data.words.map(legacyWord) });

test('constantes de la copia', () => {
  assert.equal(BACKUP_FORMAT, 'app-frances-copia');
  assert.equal(BACKUP_VERSION, 7);
  assert.equal(MAX_BACKUP_BYTES, 10 * 1024 * 1024);
});

test('ciclo completo: guardar, borrar y restaurar deja todo idéntico (y la misma cola de hoy)', async () => {
  const original = await sampleStores();
  const text = backupOf(original);

  const backend = new MemoryStorage(); // = datos del navegador borrados
  const read = readBackup(text, languageRegistry);
  assert.equal(read.fatal, null);
  restoreBackup(backend, read.backup, languageRegistry);

  const wordStore = createWordStore(backend, { initialWords: [], languages: languageRegistry, now: () => NOW });
  const studyStore = createStudyStore(backend, { now: () => NOW });
  const words = await wordStore.load();
  const study = await studyStore.load();
  assert.equal(words.corruptBackupKey, null);
  assert.equal(study.corruptBackupKey, null);
  assert.deepEqual(wordStore.getWords(), original.wordStore.getWords());
  assert.deepEqual(studyStore.getState(), original.studyStore.getState());
  const queue = (w, s) => buildQueue({ words: w.getWords(), cards: s.getState().cards, settings: s.getState().settings, today: TODAY, lang: 'fr' });
  assert.deepEqual(queue(wordStore, studyStore), queue(original.wordStore, original.studyStore));
});

test('el archivo tiene formato, versión, fecha y sangría de 2 espacios', async () => {
  const text = backupOf(await sampleStores());
  const data = JSON.parse(text);
  assert.equal(data.format, 'app-frances-copia');
  assert.equal(data.version, 7);
  assert.equal(data.createdAt, AT);
  assert.ok(text.endsWith('\n') && text.includes('\n  "format"'));
  assert.deepEqual(Object.keys(data.study).sort(), ['cards', 'history', 'settings']);
});

test('summary cuenta palabras, tarjetas y respuestas', async () => {
  const read = readBackup(backupOf(await sampleStores()), languageRegistry);
  assert.deepEqual(read.summary, { words: 4, cards: 3, answers: 4, createdAt: AT, texts: 0 });
});

const DAMAGED = 'La copia está incompleta o dañada.';
// version: la de la copia que se cambia (7 = la actual; 1 a 6 = palabras con los nombres de antes)
const mutate = async (change, version = BACKUP_VERSION) => {
  const current = JSON.parse(backupOf(await sampleStores()));
  const data = version === BACKUP_VERSION ? current : asVersion(current, version);
  change(data);
  return readBackup(JSON.stringify(data), languageRegistry);
};

test('archivos que no son una copia válida se rechazan con su motivo', async () => {
  assert.equal(readBackup(`{"format":"app-frances-copia"${FFFD}}`, languageRegistry).fatal, 'El archivo no está en UTF-8.');
  assert.equal(readBackup('esto no es JSON', languageRegistry).fatal, 'El archivo no se puede leer.');
  assert.equal(readBackup(JSON.stringify({ format: 'app-frances-vocabulario', version: 1, words: [] }), languageRegistry).fatal,
    'Este archivo es una lista de palabras: impórtalo en Palabras con «Importar».');
  assert.equal(readBackup(JSON.stringify({ format: 'otra-app' }), languageRegistry).fatal, 'Este archivo no es una copia de seguridad de la app.');
  assert.equal(readBackup('null', languageRegistry).fatal, 'Este archivo no es una copia de seguridad de la app.');
  assert.equal((await mutate((d) => { d.version = 8; })).fatal,
    'La copia es de una versión más nueva de la app. Actualiza la app y vuelve a intentarlo.');
  const bad = readBackup('esto no es JSON', languageRegistry);
  assert.equal(bad.backup, null);
  assert.equal(bad.summary, null);
});

test('una copia con datos rotos por dentro se rechaza', async () => {
  const cases = {
    'tarjeta vacía': (d) => { d.study.cards['w1:fr-es'] = {}; },
    'caja de Leitner 7': (d) => { d.study.cards['w1:fr-es'].leitner.box = 7; },
    'cards como array': (d) => { d.study.cards = []; },
    'palabra sin id': (d) => { delete d.words[0].id; },
    'dos palabras con el mismo id': (d) => { d.words[1].id = d.words[0].id; },
    'dos palabras con el mismo francés': (d) => { d.words[1].term = d.words[0].term; },
    'id de tarjeta distinto de su clave': (d) => { d.study.cards['w1:fr-es'].id = 'otra'; },
    'ajustes inválidos': (d) => { d.study.settings.newPerDay = 500; },
    'sin historial': (d) => { delete d.study.history; },
    'palabra sin español': (d) => { d.words[0].meaning = ''; },
    'repasos negativos': (d) => { d.study.cards['w1:fr-es'].sm2.reps = -1; },
    'repasos con decimales': (d) => { d.study.cards['w1:fr-es'].sm2.reps = 0.5; },
    'intervalo negativo': (d) => { d.study.cards['w1:fr-es'].sm2.interval = -3; },
    'facilidad fuera de 1,3–3,0': (d) => { d.study.cards['w1:fr-es'].sm2.ease = 9; },
    'id de tarjeta que no corresponde a su palabra': (d) => {
      const card = d.study.cards['w1:fr-es'];
      delete d.study.cards['w1:fr-es'];
      d.study.cards['otra:fr-es'] = { ...card, id: 'otra:fr-es' };
    },
  };
  for (const [name, change] of Object.entries(cases)) {
    assert.equal((await mutate(change)).fatal, DAMAGED, name);
  }
  // Las mismas en una v6, con los nombres de antes
  const legacyCases = {
    ...cases,
    'dos palabras con el mismo francés': (d) => { d.words[1].fr = d.words[0].fr; },
    'palabra sin español': (d) => { d.words[0].es = ''; },
  };
  for (const [name, change] of Object.entries(legacyCases)) {
    assert.equal((await mutate(change, 6)).fatal, DAMAGED, `v6: ${name}`);
  }
});

test('una copia hecha por la app se restaura aunque el historial tenga respuestas que la app ignora', async () => {
  const original = await sampleStores();
  // Progreso ignora estas respuestas; la app las guarda y las carga sin problema
  const odd = [
    { at: AT, date: '', cardId: 'w1:fr-es', wordId: 'w1', direction: 'fr-es', answer: 'good', algorithm: 'sm2' },
    { at: AT, date: TODAY, cardId: 'w1:fr-es', wordId: 'w1', direction: 'fr-es', answer: 'maybe', algorithm: 'sm2' },
    { kind: 'quiz', at: AT, date: TODAY, wordId: 'w4', mode: 'write', correct: 'sí', accentOnly: false },
    {},
  ];
  for (const entry of odd) await original.studyStore.recordQuizAnswer(entry);
  const read = readBackup(backupOf(original), languageRegistry);
  assert.equal(read.fatal, null);
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, languageRegistry);
  const studyStore = createStudyStore(backend, { now: () => NOW });
  await studyStore.load();
  assert.deepEqual(studyStore.getState(), original.studyStore.getState());
});

test('una palabra con el carácter de reemplazo «\uFFFD» no impide guardar ni restaurar la copia', async () => {
  const original = await sampleStores();
  await original.wordStore.saveWord({ lang: 'fr', term: `le caf${FFFD}`, meaning: 'el café', exampleTerm: '', exampleMeaning: '', category: '', fields: { gender: 'm' }, needsReview: false });
  const read = readBackup(backupOf(original), languageRegistry);
  assert.equal(read.fatal, null);
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, languageRegistry);
  const wordStore = createWordStore(backend, { initialWords: [], languages: languageRegistry, now: () => NOW });
  await wordStore.load();
  assert.deepEqual(wordStore.getWords(), original.wordStore.getWords());
});

test('si también falla la vuelta atrás, se informa del error original (falta de espacio)', async () => {
  const { backend } = await sampleStores();
  const { backup } = readBackup(backupOf(await sampleStores()), languageRegistry);
  backend.failOn = STUDY_KEY;
  backend.failAfter = 'armed';
  assert.throws(() => restoreBackup(backend, backup, languageRegistry), (error) => error instanceof StorageError && error.code === 'quota');
});

test('una copia vacía (sin palabras ni historial) es válida', () => {
  const text = buildBackup({ words: [], study: { cards: {}, history: [], settings: { algorithm: 'sm2', direction: 'fr-es', newPerDay: 10, requireAccents: false } }, now: NOW });
  const read = readBackup(text, languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.summary, { words: 0, cards: 0, answers: 0, createdAt: AT, texts: 0 });
});

test('si falla la escritura del progreso, las palabras vuelven a como estaban', async () => {
  const { backend } = await sampleStores();
  const before = backend.getItem(STORAGE_KEY);
  const otherBackup = readBackup(buildBackup({ words: [], study: { cards: {}, history: [], settings: { algorithm: 'sm2', direction: 'fr-es', newPerDay: 10, requireAccents: false } }, now: NOW }), languageRegistry).backup;
  backend.failOn = STUDY_KEY;
  assert.throws(() => restoreBackup(backend, otherBackup, languageRegistry), (error) => error instanceof StorageError && error.code === 'quota');
  assert.equal(backend.getItem(STORAGE_KEY), before);
});

test('si antes no había palabras guardadas y falla, la clave de palabras queda sin escribir', async () => {
  const backend = new MemoryStorage();
  const { backup } = readBackup(backupOf(await sampleStores()), languageRegistry);
  backend.failOn = STUDY_KEY;
  assert.throws(() => restoreBackup(backend, backup, languageRegistry), StorageError);
  assert.equal(backend.getItem(STORAGE_KEY), null);
});

test('nombre del archivo con la fecha local', () => {
  assert.equal(backupFileName(new Date(2026, 10, 23, 23, 59)), 'copia-frances-2026-11-23.json');
});

test('una copia grande se arma y se lee en menos de 1 s', () => {
  const words = Array.from({ length: 5000 }, (_, i) => ({
    id: `w${i}`, lang: 'fr', term: `mot ${i}`, meaning: `palabra ${i}`, exampleTerm: '', exampleMeaning: '', category: '',
    fields: { gender: null }, needsReview: false, lemma: `mot ${i}`, createdAt: AT, updatedAt: AT,
  }));
  const history = Array.from({ length: 20000 }, (_, i) => ({
    at: AT, date: TODAY, cardId: `w${i % 5000}:fr-es`, wordId: `w${i % 5000}`, direction: 'fr-es', answer: 'good', algorithm: 'sm2',
  }));
  const start = performance.now();
  const text = buildBackup({ words, study: { cards: {}, history, settings: { algorithm: 'sm2', direction: 'fr-es', newPerDay: 10, requireAccents: false } }, now: NOW });
  const read = readBackup(text, languageRegistry);
  const elapsed = performance.now() - start;
  assert.equal(read.fatal, null);
  assert.equal(read.summary.answers, 20000);
  assert.ok(elapsed < 1000, `tardó ${elapsed} ms`);
});

// --- Etapa 10: copia v2 con lang y lemma, y lectura de copias v1 ---

// Copia v1 como la escribía la app antes de la Etapa 10: sin lang ni lemma
async function v1Backup() {
  const data = asVersion(JSON.parse(backupOf(await sampleStores())), 1);
  for (const word of data.words) { delete word.lang; delete word.lemma; }
  return data;
}

test('buildBackup escribe version 7 y palabras con lang y lemma', async () => {
  const data = JSON.parse(backupOf(await sampleStores()));
  assert.equal(data.version, 7);
  for (const word of data.words) {
    assert.equal(word.lang, 'fr');
    assert.equal(word.lemma, lemmaOf(word.term, word.fields.gender));
  }
});

test('la copia v7 guarda las palabras en el esquema 3 (term, meaning, …)', async () => {
  const data = JSON.parse(backupOf(await sampleStores()));
  for (const word of data.words) {
    for (const key of ['term', 'meaning', 'exampleTerm', 'exampleMeaning', 'fields']) assert.ok(key in word, key);
    for (const key of ['fr', 'es', 'exampleFr', 'exampleEs', 'gender']) assert.equal(key in word, false, key);
  }
  assert.equal(data.words[0].term, "l'élève");
  assert.equal(data.words[0].meaning, 'el alumno');
});

test('readBackup lee una copia v1 y calcula lang y lemma', async () => {
  const data = await v1Backup();
  data.words[0].gender = 'm';
  data.words[0].fr = "l'élève";
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.backup.words[0].lemma, 'élève');
  for (const word of read.backup.words) {
    assert.equal(word.lang, 'fr');
    assert.equal(word.lemma, lemmaOf(word.term, word.fields.gender));
  }
});

test('una copia v1 restaurada conserva las tarjetas enlazadas y se guarda como schema 3', async () => {
  const data = await v1Backup();
  const read = readBackup(JSON.stringify(data), languageRegistry);
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, languageRegistry);
  assert.equal(JSON.parse(backend.getItem(STORAGE_KEY)).schemaVersion, 3);
  const wordStore = createWordStore(backend, { initialWords: [], languages: languageRegistry, now: () => NOW });
  const studyStore = createStudyStore(backend, { now: () => NOW });
  await wordStore.load();
  await studyStore.load();
  // La migración no se repite: no hay copia v1 ni v2 extra
  assert.deepEqual([...backend.data.keys()].filter((k) => k.startsWith(`${STORAGE_KEY}-v1`) || k.startsWith(`${STORAGE_KEY}-v2`)), []);
  const ids = new Set(wordStore.getWords().map((w) => w.id));
  const { cards } = studyStore.getState();
  assert.equal(Object.keys(cards).length, 3);
  for (const [id, card] of Object.entries(cards)) {
    assert.ok(ids.has(card.wordId), id);
    assert.equal(id, cardIdOf(card.wordId, card.direction));
  }
});

test('el lemma guardado en la copia no se cree: se recalcula', async () => {
  const data = JSON.parse(backupOf(await sampleStores()));
  data.words[0].lemma = 'mentira';
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.backup.words[0].lemma, lemmaOf(data.words[0].term, data.words[0].fields.gender));
  // Igual en una v6
  const old = asVersion(JSON.parse(backupOf(await sampleStores())), 6);
  old.words[0].lemma = 'mentira';
  assert.equal(readBackup(JSON.stringify(old), languageRegistry).backup.words[0].lemma, lemmaOf(old.words[0].fr, old.words[0].gender));
});

test('una copia v2 con lang distinto de fr está dañada', async () => {
  for (const version of [2, 6]) {
    assert.equal((await mutate((d) => { d.words[0].lang = 'en'; }, version)).fatal, DAMAGED, `v${version}`);
  }
});

// --- Etapa 11: copia v3 con historias ---

const settings = { algorithm: 'sm2', direction: 'fr-es', newPerDay: 10, requireAccents: false };
const emptyStudy = { cards: {}, history: [], settings };
const BODY = "Marie habite à Paris. Elle aime le café. Chaque matin, elle va à l’école. Le soir, elle lit un livre.";
const makeStory = (over = {}) => ({
  id: 't1',
  lang: 'fr',
  title: 'Marie à Paris',
  body: BODY,
  level: 'A1.2',
  topic: 'la ville',
  source: { ...GENERATED_SOURCE },
  quiz: {
    lang: 'es',
    questions: [1, 2, 3, 4].map((i) => ({
      question: `Pregunta ${i} ?`, options: ['A', 'B', 'C'], answer: 1, explanation: 'Porque sí.', evidence: 'Elle aime le café.',
    })),
  },
  status: 'approved',
  readAt: null,
  quizResult: { correct: 3, total: 4, at: AT },
  createdAt: AT,
  updatedAt: AT,
  ...over,
});
const v5Data = async (texts = [makeStory(), makeStory({ id: 't2', title: "L'été à la mer" })]) => JSON.parse(buildBackup({
  words: (await sampleStores()).wordStore.getWords(), study: emptyStudy, texts, now: NOW,
}));

test('buildBackup v7 incluye las historias', async () => {
  const data = await v5Data();
  assert.equal(data.version, 7);
  assert.equal(data.texts.length, 2);
  assert.equal(data.texts[1].title, "L'été à la mer");
});

test('readBackup lee v1 y v2 con texts y build null (no traían historias ni frases)', async () => {
  for (const version of [1, 2]) {
    const data = asVersion(await v5Data(), version);
    delete data.texts;
    delete data.build;
    if (version === 1) for (const w of data.words) { delete w.lang; delete w.lemma; }
    const read = readBackup(JSON.stringify(data), languageRegistry);
    assert.equal(read.fatal, null, `v${version}`);
    assert.equal(read.backup.texts, null);
    assert.equal(read.backup.build, null);
    assert.equal(read.summary.texts, undefined);
  }
});

test('readBackup lee v5 con historias y las cuenta', async () => {
  const read = readBackup(JSON.stringify(await v5Data()), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.backup.texts.length, 2);
  assert.equal(read.summary.texts, 2);
  assert.equal(readBackup(JSON.stringify(await v5Data([])), languageRegistry).backup.texts.length, 0);
});

test('v5 con historias inválidas o sin historias está dañada; v8 es más nueva', async () => {
  const cases = {
    'sin texts': (d) => { delete d.texts; },
    'texts no es lista': (d) => { d.texts = {}; },
    'historia sin evidencia en el texto': (d) => { d.texts[0].quiz.questions[0].evidence = 'no está'; },
    'historia con nivel raro': (d) => { d.texts[0].level = 'C2'; },
    'historia sin id': (d) => { delete d.texts[0].id; },
    'dos historias con el mismo id': (d) => { d.texts[1].id = d.texts[0].id; },
    'elemento que no es objeto': (d) => { d.texts[0] = 5; },
  };
  for (const [name, change] of Object.entries(cases)) {
    const data = await v5Data();
    change(data);
    assert.equal(readBackup(JSON.stringify(data), languageRegistry).fatal, DAMAGED, name);
  }
  const data = await v5Data();
  data.version = 8;
  assert.match(readBackup(JSON.stringify(data), languageRegistry).fatal, /más nueva/);
});

test('restaurar una v5 reemplaza palabras, progreso e historias, con ida y vuelta idéntica', async () => {
  const texts = [makeStory(), makeStory({ id: 't2', title: "L'été à la mer" })];
  const original = await sampleStores();
  const { cards, history, settings: s } = original.studyStore.getState();
  const text = buildBackup({ words: original.wordStore.getWords(), study: { cards, history, settings: s }, texts, now: NOW });
  const backend = new MemoryStorage({});
  backend.setItem(TEXTS_KEY, JSON.stringify({ schemaVersion: 1, texts: [makeStory({ id: 'viejo' })] }));
  restoreBackup(backend, readBackup(text, languageRegistry).backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(TEXTS_KEY)), { schemaVersion: 1, texts });
  const again = readBackup(buildBackup({ words: original.wordStore.getWords(), study: { cards, history, settings: s }, texts: JSON.parse(backend.getItem(TEXTS_KEY)).texts, now: NOW }), languageRegistry);
  assert.deepEqual(again.backup.texts, texts);
});

test('restaurar una copia sin historias no toca las historias guardadas', async () => {
  const data = asVersion(await v5Data(), 2);
  delete data.texts;
  delete data.build;
  const backend = new MemoryStorage({});
  const mine = JSON.stringify({ schemaVersion: 1, texts: [makeStory({ id: 'mia' })] });
  backend.setItem(TEXTS_KEY, mine);
  restoreBackup(backend, readBackup(JSON.stringify(data), languageRegistry).backup, languageRegistry);
  assert.equal(backend.getItem(TEXTS_KEY), mine);
  const empty = new MemoryStorage({});
  restoreBackup(empty, readBackup(JSON.stringify(data), languageRegistry).backup, languageRegistry);
  assert.equal(empty.getItem(TEXTS_KEY), null);
});

test('si falla escribir las historias, se deshacen palabras y progreso (con datos previos o sin ellos)', async () => {
  const { backup } = readBackup(JSON.stringify(await v5Data()), languageRegistry);
  const previous = await sampleStores();
  const before = { words: previous.backend.getItem(STORAGE_KEY), study: previous.backend.getItem(STUDY_KEY) };
  previous.backend.setItem(TEXTS_KEY, '{"schemaVersion":1,"texts":[]}');
  previous.backend.failOn = TEXTS_KEY;
  assert.throws(() => restoreBackup(previous.backend, backup, languageRegistry), StorageError);
  assert.equal(previous.backend.getItem(STORAGE_KEY), before.words);
  assert.equal(previous.backend.getItem(STUDY_KEY), before.study);
  assert.equal(previous.backend.getItem(TEXTS_KEY), '{"schemaVersion":1,"texts":[]}');

  const fresh = new MemoryStorage({});
  fresh.failOn = TEXTS_KEY;
  assert.throws(() => restoreBackup(fresh, backup, languageRegistry), StorageError);
  assert.deepEqual([...fresh.data.keys()], []);
});

test('si falla escribir el progreso en una v5, las historias no se tocan y las palabras se deshacen', async () => {
  const { backup } = readBackup(JSON.stringify(await v5Data()), languageRegistry);
  const backend = new MemoryStorage({});
  backend.failOn = STUDY_KEY;
  assert.throws(() => restoreBackup(backend, backup, languageRegistry), StorageError);
  assert.deepEqual([...backend.data.keys()], []);
});

test('el texto de la ventana de restaurar dice qué se reemplaza', () => {
  const tail = ' No se puede deshacer. Si quieres conservarlos, guarda antes una copia.';
  assert.equal(restoreWarning({ texts: [], build: { progress: {}, cards: {} } }),
    `Se reemplazarán tus palabras, tu progreso, tus historias y tus frases.${tail}`);
  assert.equal(restoreWarning({ texts: [], build: null }),
    `Se reemplazarán tus palabras, tu progreso y tus historias (esta copia no trae tus frases: las tuyas se mantienen).${tail}`);
  assert.equal(restoreWarning({ texts: null, build: null }),
    `Se reemplazarán tus palabras y tu progreso (esta copia no trae historias ni frases: las tuyas se mantienen).${tail}`);
});

test('una copia grande con historias se arma y se lee bien', async () => {
  const texts = Array.from({ length: 200 }, (_, i) => makeStory({ id: `t${i}` }));
  const read = readBackup(buildBackup({ words: [], study: emptyStudy, texts, now: NOW }), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.summary.texts, 200);
});

// --- Frases (Construir frases) ---
const BUILD_SM2 = { reps: 0, interval: 0, ease: 2.5, lapses: 0, due: '2026-05-02' };
const sampleBuild = () => ({
  progress: { 'fr-a1-01': { startedAt: '2026-05-01', completedAt: null, exercises: { e1: { fails: 2, lastCorrectAt: null } } } },
  cards: {
    'ex:fr-a1-01:e1': {
      id: 'ex:fr-a1-01:e1', kind: 'exercise', lessonId: 'fr-a1-01', exerciseId: 'e1', createdAt: AT, introducedOn: '2026-05-01',
      lastReviewedAt: null, sm2: BUILD_SM2, leitner: { box: 0, due: '2026-05-02' },
    },
  },
});
const v5WithBuild = async (build = sampleBuild()) => JSON.parse(buildBackup({
  words: [], study: emptyStudy, texts: [], build, now: NOW,
}));

test('v5 guarda las frases y la ida y vuelta es idéntica', async () => {
  const build = sampleBuild();
  const data = await v5WithBuild(build);
  assert.equal(data.version, 7);
  assert.deepEqual(data.build, build);
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.build, build);
  const backend = new MemoryStorage({});
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(BUILD_KEY)), { schemaVersion: 2, ...build });
  const again = readBackup(buildBackup({ words: [], study: emptyStudy, texts: [], build: JSON.parse(backend.getItem(BUILD_KEY)), now: NOW }), languageRegistry);
  assert.deepEqual(again.backup.build, build);
});

test('una v3 se lee con build null y restaurarla deja intacto app-frances-build', async () => {
  const data = await v5WithBuild();
  data.version = 3;
  delete data.build;
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.backup.build, null);
  const backend = new MemoryStorage({});
  const mine = JSON.stringify({ schemaVersion: 1, ...sampleBuild() });
  backend.setItem(BUILD_KEY, mine);
  restoreBackup(backend, read.backup, languageRegistry);
  assert.equal(backend.getItem(BUILD_KEY), mine);
  const empty = new MemoryStorage({});
  restoreBackup(empty, read.backup, languageRegistry);
  assert.equal(empty.getItem(BUILD_KEY), null);
});

test('una v4 o una v5 con frases inválidas o sin ellas está dañada', async () => {
  const cases = {
    'sin build': (d) => { delete d.build; },
    'build no es objeto': (d) => { d.build = []; },
    'tarjeta con kind raro': (d) => { d.build.cards['ex:fr-a1-01:e1'].kind = 'x'; },
    'progreso mal formado': (d) => { d.build.progress['fr-a1-01'] = 5; },
    'frase propia con un error null': (d) => {
      const { sm2, leitner, createdAt } = d.build.cards['ex:fr-a1-01:e1'];
      d.build.cards['own:1'] = { id: 'own:1', kind: 'own', situation: 's', original: 'a', corrected: 'b', errors: [null], createdAt, introducedOn: null, lastReviewedAt: null, sm2, leitner };
    },
  };
  for (const version of [4, 5]) {
    for (const [name, change] of Object.entries(cases)) {
      const data = await v5WithBuild();
      data.version = version;
      change(data);
      assert.equal(readBackup(JSON.stringify(data), languageRegistry).fatal, DAMAGED, `v${version}: ${name}`);
    }
  }
  // El resultado de la última práctica también se valida
  for (const lastPractice of [{ firstTry: 4, total: 3, date: TODAY }, { firstTry: 0, total: 0, date: TODAY }, { firstTry: 1, total: 3, date: '25/11/2026' }]) {
    const data = await v5WithBuild();
    data.build.progress['fr-a1-01'].lastPractice = lastPractice;
    assert.equal(readBackup(JSON.stringify(data), languageRegistry).fatal, DAMAGED, JSON.stringify(lastPractice));
  }
});

test('si falla escribir las frases, se deshacen las cuatro claves', async () => {
  const { backup } = readBackup(JSON.stringify(await v5WithBuild()), languageRegistry);
  const previous = await sampleStores();
  const old = { words: previous.backend.getItem(STORAGE_KEY), study: previous.backend.getItem(STUDY_KEY) };
  previous.backend.setItem(TEXTS_KEY, '{"schemaVersion":1,"texts":[]}');
  previous.backend.setItem(BUILD_KEY, '{"schemaVersion":1,"progress":{},"cards":{}}');
  previous.backend.failOn = BUILD_KEY;
  assert.throws(() => restoreBackup(previous.backend, backup, languageRegistry), StorageError);
  assert.equal(previous.backend.getItem(STORAGE_KEY), old.words);
  assert.equal(previous.backend.getItem(STUDY_KEY), old.study);
  assert.equal(previous.backend.getItem(TEXTS_KEY), '{"schemaVersion":1,"texts":[]}');
  assert.equal(previous.backend.getItem(BUILD_KEY), '{"schemaVersion":1,"progress":{},"cards":{}}');
  const fresh = new MemoryStorage({});
  fresh.failOn = BUILD_KEY;
  assert.throws(() => restoreBackup(fresh, backup, languageRegistry), StorageError);
  assert.deepEqual([...fresh.data.keys()], []);
});

// --- Etapa 14: copia v5 con el resultado de la última práctica y lectura de copias v4 ---
const buildWithPractice = () => {
  const build = sampleBuild();
  build.progress['fr-a1-01'].completedAt = '2026-05-03';
  build.progress['fr-a1-01'].lastPractice = { firstTry: 8, total: 10, date: '2026-05-03' };
  build.progress['fr-a1-02'] = { startedAt: '2026-05-04', completedAt: null, exercises: {} };
  return build;
};

test('una v5 hace ida y vuelta con lastPractice y se restaura como schemaVersion 2', async () => {
  const build = buildWithPractice();
  const data = await v5WithBuild(build);
  assert.equal(data.version, 7);
  assert.deepEqual(data.build.progress['fr-a1-01'].lastPractice, { firstTry: 8, total: 10, date: '2026-05-03' });
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.build, build);
  const backend = new MemoryStorage({});
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(BUILD_KEY)), { schemaVersion: 2, ...build });
  // El almacén lo carga tal cual, sin migrar ni dar por dañado
  const store = createBuildStore(backend, { now: () => NOW });
  assert.deepEqual(await store.load(), { corruptBackupKey: null, migrationError: null });
  assert.deepEqual(store.getState(), build);
});

test('una v4 hecha antes de la Etapa 14 se lee y su build queda en v2 sin perder nada', async () => {
  const data = await v5WithBuild();
  data.version = 4; // así la escribía la app: build v1, sin lastPractice
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.build, sampleBuild());
  assert.deepEqual(read.backup.texts, []);
  const backend = new MemoryStorage({});
  backend.setItem(BUILD_KEY, JSON.stringify({ schemaVersion: 2, ...buildWithPractice() }));
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(BUILD_KEY)), { schemaVersion: 2, ...sampleBuild() });
  const store = createBuildStore(backend, { now: () => NOW });
  assert.deepEqual(await store.load(), { corruptBackupKey: null, migrationError: null });
  assert.deepEqual(store.getState(), sampleBuild());
  // Y la ventana de restaurar avisa de que se reemplazan las frases
  assert.match(restoreWarning(read.backup), /tus historias y tus frases\./);
});

test('el aviso de restaurar nombra las frases en una v4 y en una v5', async () => {
  for (const version of [4, 5]) {
    const data = await v5WithBuild();
    data.version = version;
    assert.equal(restoreWarning(readBackup(JSON.stringify(data), languageRegistry).backup),
      'Se reemplazarán tus palabras, tu progreso, tus historias y tus frases. No se puede deshacer. Si quieres conservarlos, guarda antes una copia.',
      `v${version}`);
  }
});

test('si falla escribir las frases de una v4, se deshacen las cuatro claves', async () => {
  const data = await v5WithBuild();
  data.version = 4;
  const { backup } = readBackup(JSON.stringify(data), languageRegistry);
  const previous = await sampleStores();
  const old = { words: previous.backend.getItem(STORAGE_KEY), study: previous.backend.getItem(STUDY_KEY) };
  const mineBuild = JSON.stringify({ schemaVersion: 2, ...buildWithPractice() });
  previous.backend.setItem(TEXTS_KEY, '{"schemaVersion":1,"texts":[]}');
  previous.backend.setItem(BUILD_KEY, mineBuild);
  previous.backend.failOn = BUILD_KEY;
  assert.throws(() => restoreBackup(previous.backend, backup, languageRegistry), StorageError);
  assert.equal(previous.backend.getItem(STORAGE_KEY), old.words);
  assert.equal(previous.backend.getItem(STUDY_KEY), old.study);
  assert.equal(previous.backend.getItem(TEXTS_KEY), '{"schemaVersion":1,"texts":[]}');
  assert.equal(previous.backend.getItem(BUILD_KEY), mineBuild);
});

// --- Etapa 15: copia v6 con frases y traducción ---
const FR_SENTENCES = ['Marie habite à Paris.', 'Elle aime le café.', 'Chaque matin, elle va à l’école.', 'Le soir, elle lit un livre.'];
const ES_SENTENCES = ['María vive en París.', 'Le gusta el café.', 'Cada mañana va a la escuela.', 'Por la noche lee un libro.'];
const translated = (over = {}) => makeStory({
  sentences: [...FR_SENTENCES],
  translation: { lang: 'es', status: 'review', sentences: [...ES_SENTENCES] },
  ...over,
});

test('v7 hace ida y vuelta con frases y traducción', async () => {
  const texts = [translated(), makeStory({ id: 't2' })];
  const data = await v5Data(texts);
  assert.equal(data.version, 7);
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.texts, texts);
  const backend = new MemoryStorage({});
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(TEXTS_KEY)), { schemaVersion: 1, texts });
});

test('una v5 sin frases ni traducción se restaura', async () => {
  const data = asVersion(await v5Data(), 5);
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.backup.texts.length, 2);
  assert.equal(read.backup.texts[0].translation, undefined);
});

test('una traducción de largo distinto marca la copia como dañada', async () => {
  const data = await v5Data([translated({ translation: { lang: 'es', status: 'review', sentences: ES_SENTENCES.slice(1) } })]);
  assert.equal(readBackup(JSON.stringify(data), languageRegistry).fatal, DAMAGED);
});

test('una v8 da el error de versión más nueva', async () => {
  const data = await v5Data([translated()]);
  data.version = 8;
  assert.match(readBackup(JSON.stringify(data), languageRegistry).fatal, /más nueva/);
});

// --- Etapa 16: progreso de las lecciones nuevas (fr-a2-02) ---
test('v7 con progreso de fr-a2-02, lastPractice y una tarjeta ex:fr-a2-02:x3 hace ida y vuelta', async () => {
  const build = sampleBuild();
  build.progress['fr-a2-02'] = {
    startedAt: '2026-05-05', completedAt: '2026-05-06',
    exercises: { x3: { fails: 1, lastCorrectAt: '2026-05-06' } },
    lastPractice: { firstTry: 5, total: 6, date: '2026-05-06' },
  };
  build.cards['ex:fr-a2-02:x3'] = {
    id: 'ex:fr-a2-02:x3', kind: 'exercise', lessonId: 'fr-a2-02', exerciseId: 'x3', createdAt: AT, introducedOn: '2026-05-06',
    lastReviewedAt: null, sm2: BUILD_SM2, leitner: { box: 0, due: '2026-05-07' },
  };
  const data = await v5WithBuild(build);
  assert.equal(data.version, 7);
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.build, build);
  const backend = new MemoryStorage({});
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(BUILD_KEY)), { schemaVersion: 2, ...build });
  const store = createBuildStore(backend, { now: () => NOW });
  assert.deepEqual(await store.load(), { corruptBackupKey: null, migrationError: null });
  assert.deepEqual(store.getState(), build);
});

test('una v5 con progreso solo de fr-a1-01 se restaura sin cambios', async () => {
  const data = await v5WithBuild();
  data.version = 5;
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.build, sampleBuild());
  const backend = new MemoryStorage({});
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(JSON.parse(backend.getItem(BUILD_KEY)), { schemaVersion: 2, ...sampleBuild() });
});

// --- Etapa 18: ajustes del estudio v2 al leer copias antiguas ---

test('buildBackup guarda los ajustes con la dirección de antes, para que la versión anterior la lea', async () => {
  const original = await sampleStores();
  assert.equal(original.studyStore.getState().settings.direction, 'to-es');
  const data = JSON.parse(backupOf(original));
  assert.deepEqual(data.study.settings, { algorithm: 'leitner', direction: 'fr-es', newPerDay: 5, requireAccents: true });
  // Al leerla vuelve a la genérica
  assert.equal(readBackup(JSON.stringify(data), languageRegistry).backup.study.settings.direction, 'to-es');
});

test('restaurar una v6 con direction es-fr guarda from-es y no está dañada', async () => {
  const data = asVersion(JSON.parse(backupOf(await sampleStores())), 6);
  data.study.settings.direction = 'es-fr'; // así guardaban los ajustes las copias v1 a v6
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.equal(read.backup.study.settings.direction, 'from-es');
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, languageRegistry);
  // Se guarda como lo entiende la versión anterior: schemaVersion 1 y 'es-fr'
  const stored = JSON.parse(backend.getItem(STUDY_KEY));
  assert.equal(stored.schemaVersion, 1);
  assert.deepEqual(stored.settings, { algorithm: 'leitner', direction: 'es-fr', newPerDay: 5, requireAccents: true });
  assert.deepEqual(stored.cards, data.study.cards);
  assert.deepEqual(stored.history, data.study.history);
  const loaded = await createStudyStore(backend, { now: () => NOW }).load();
  assert.equal(loaded.corruptBackupKey, null);
  assert.equal(loaded.settings.direction, 'from-es');
  // Ni copias aparte del estudio ni datos dañados
  assert.deepEqual([...backend.data.keys()].filter((k) => k.startsWith(`${STUDY_KEY}-`)), []);
});

test('una copia v1 con ajustes fr-es y sin requireAccents se restaura con to-es', async () => {
  const data = await v1Backup();
  data.study.settings = { algorithm: 'sm2', direction: 'fr-es', newPerDay: 10 };
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.study.settings, { algorithm: 'sm2', direction: 'to-es', newPerDay: 10, requireAccents: false });
});

test('una copia con una dirección desconocida en los ajustes sigue dañada', async () => {
  assert.equal((await mutate((d) => { d.study.settings.direction = 'zz'; })).fatal, DAMAGED);
});

test('una tarjeta de la copia con dirección genérica (to-es) está dañada: las tarjetas no cambian', async () => {
  const generic = (d) => {
    const card = d.study.cards['w1:fr-es'];
    delete d.study.cards['w1:fr-es'];
    d.study.cards['w1:to-es'] = { ...card, id: 'w1:to-es', direction: 'to-es' };
  };
  assert.equal((await mutate(generic, 6)).fatal, DAMAGED);
  // En una v7, «to» sería el idioma de la tarjeta: la app no lo conoce y no la restaura
  assert.equal((await mutate(generic)).fatal, BACKUP_ERRORS.unknownLang);
});

// --- Etapa 18: copia v7 con todos los idiomas; restaurar reemplaza solo los que trae la copia ---
const multi = registryWith(french, fake);
const langOfCard = (card) => card.direction.split('-').find((code) => code !== 'es');
const ofLang = ({ words, study }, code) => ({
  words: words.filter((w) => w.lang === code),
  cards: Object.fromEntries(Object.entries(study.cards).filter(([, card]) => langOfCard(card) === code)),
  history: study.history.filter((e) => (e.lang ?? (e.direction ? langOfCard(e) : 'fr')) === code),
});
const snapshot = (backend) => new Map(backend.data);

// Francés (sampleStores) y además palabras, tarjetas e historial de Prueba (xx): w5 y w6
async function twoLangStores(backend = new MemoryStorage()) {
  const stores = await sampleStores(backend, multi);
  for (const [term, meaning] of [['Kato', 'el gato'], ['Hundo', 'el perro']]) {
    assert.equal((await stores.wordStore.saveWord({ lang: 'xx', term, meaning, exampleTerm: '', exampleMeaning: '', category: '', fields: {}, needsReview: false })).ok, true);
  }
  for (const [wordId, direction] of [['w5', 'xx-es'], ['w6', 'es-xx']]) {
    const card = review(newCard(wordId, direction), 'good', TODAY, AT);
    await stores.studyStore.recordReview(card, { at: AT, date: TODAY, cardId: card.id, wordId, direction, answer: 'good', algorithm: 'sm2' });
  }
  await stores.studyStore.recordQuizAnswer({ kind: 'quiz', lang: 'xx', at: AT, date: TODAY, wordId: 'w6', mode: 'write', correct: true, accentOnly: false });
  return stores;
}
const stateOf = ({ wordStore, studyStore }) => ({ words: wordStore.getWords(), study: studyStore.getState() });
// Lo que queda guardado, leído como lo lee la app
async function loadedState(backend) {
  const wordStore = createWordStore(backend, { initialWords: [], languages: multi, now: () => NOW });
  const studyStore = createStudyStore(backend, { now: () => NOW });
  assert.equal((await wordStore.load()).corruptBackupKey, null);
  assert.equal((await studyStore.load()).corruptBackupKey, null);
  return stateOf({ wordStore, studyStore });
}

test('restaurar una v6 con fr y xx guardados reemplaza solo fr y deja xx idéntico', async () => {
  const mine = await twoLangStores();
  const before = stateOf(mine);
  const data = asVersion(JSON.parse(backupOf(await sampleStores())), 6);
  data.words.pop(); // la copia trae 3 palabras de francés en vez de 4
  const read = readBackup(JSON.stringify(data), multi);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.langs, ['fr']);
  restoreBackup(mine.backend, read.backup, multi);
  const after = await loadedState(mine.backend);
  assert.deepEqual(ofLang(after, 'xx'), ofLang(before, 'xx'));
  assert.equal(ofLang(before, 'xx').words.length, 2);
  assert.equal(Object.keys(ofLang(before, 'xx').cards).length, 2);
  assert.equal(ofLang(before, 'xx').history.length, 3);
  assert.deepEqual(ofLang(after, 'fr').words, read.backup.words);
  assert.equal(ofLang(after, 'fr').words.length, 3);
  assert.deepEqual(ofLang(after, 'fr').cards, read.backup.study.cards);
  assert.deepEqual(ofLang(after, 'fr').history, read.backup.study.history);
  assert.deepEqual(after.study.settings, read.backup.study.settings);
});

test('restaurar una v7 que solo trae xx deja fr intacto', async () => {
  const mine = await twoLangStores();
  const before = stateOf(mine);
  const word = { id: 'x1', lang: 'xx', term: 'Muso', meaning: 'el ratón', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false, lemma: 'muso', fields: {}, createdAt: AT, updatedAt: AT };
  const card = review(newCard('x1', 'es-xx'), 'easy', TODAY, AT);
  const entry = { at: AT, date: TODAY, cardId: card.id, wordId: 'x1', direction: 'es-xx', answer: 'easy', algorithm: 'sm2' };
  const settingsXx = { algorithm: 'sm2', direction: 'from-es', newPerDay: 3, requireAccents: false };
  const read = readBackup(buildBackup({ words: [word], study: { cards: { [card.id]: card }, history: [entry], settings: settingsXx }, now: NOW }), multi);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.langs, ['xx']);
  restoreBackup(mine.backend, read.backup, multi);
  const after = await loadedState(mine.backend);
  assert.deepEqual(ofLang(after, 'fr'), ofLang(before, 'fr'));
  assert.deepEqual(ofLang(after, 'xx'), { words: [word], cards: { [card.id]: card }, history: [entry] });
  assert.deepEqual(after.study.settings, settingsXx);
});

// Palabras guardadas aún en v2 (la migración no se pudo guardar) y el estudio en v1
async function v2Stored() {
  const original = await sampleStores();
  const backend = new MemoryStorage({
    [STORAGE_KEY]: JSON.stringify({ schemaVersion: 2, words: original.wordStore.getWords().map(legacyWord) }),
    [STUDY_KEY]: original.backend.getItem(STUDY_KEY),
  });
  return { backend, original };
}

test('foco 3: con las palabras guardadas en v2 y sin xx, restaurar una v6 funciona', async () => {
  const { backend } = await v2Stored();
  const data = asVersion(JSON.parse(backupOf(await sampleStores())), 6);
  data.words.pop();
  const read = readBackup(JSON.stringify(data), multi);
  restoreBackup(backend, read.backup, multi);
  assert.equal(JSON.parse(backend.getItem(STORAGE_KEY)).schemaVersion, 3);
  const after = await loadedState(backend);
  assert.deepEqual(after.words, read.backup.words);
  assert.deepEqual(after.study.cards, read.backup.study.cards);
});

test('foco 3: las palabras v2 que se conservan se guardan convertidas a v3, sin perder nada', async () => {
  const { backend, original } = await v2Stored();
  const word = { id: 'x1', lang: 'xx', term: 'Muso', meaning: 'el ratón', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false, lemma: 'muso', fields: {}, createdAt: AT, updatedAt: AT };
  const read = readBackup(buildBackup({ words: [word], study: { cards: {}, history: [], settings }, now: NOW }), multi);
  restoreBackup(backend, read.backup, multi);
  const stored = JSON.parse(backend.getItem(STORAGE_KEY));
  assert.equal(stored.schemaVersion, 3);
  assert.deepEqual(stored.words, [...original.wordStore.getWords(), word]);
  // La app las carga sin volver a migrar
  const after = await loadedState(backend);
  assert.deepEqual([...backend.data.keys()].filter((k) => k.startsWith(`${STORAGE_KEY}-v`)), []);
  assert.deepEqual(after.study.cards, original.studyStore.getState().cards);
  assert.deepEqual(after.study.history, original.studyStore.getState().history);
});

test('mergeBackup no se rompe con un null entre las palabras guardadas', () => {
  const word = { id: 'x1', lang: 'xx', term: 'Muso', meaning: 'el ratón', fields: {} };
  const merged = mergeBackup({ words: [null, word], study: { cards: {}, history: [] } },
    { words: [], study: { cards: {}, history: [], settings }, langs: ['fr'] });
  assert.equal(merged.ok, true);
  assert.deepEqual(merged.words, [word]);
});

test('si lo guardado no se puede leer, restaurar lo toma como vacío', async () => {
  const backend = new MemoryStorage({ [STORAGE_KEY]: 'roto{', [STUDY_KEY]: '{"cards":5}' });
  const read = readBackup(backupOf(await sampleStores()), multi);
  restoreBackup(backend, read.backup, multi);
  const after = await loadedState(backend);
  assert.deepEqual(after.words, read.backup.words);
  assert.deepEqual(after.study.cards, read.backup.study.cards);
  assert.deepEqual(after.study.history, read.backup.study.history);
});

test('una palabra conservada con el mismo id que una de la copia: idClash y no se escribe nada', async () => {
  const mine = await twoLangStores();
  const data = JSON.parse(backupOf(await sampleStores()));
  data.words[0].id = 'w5'; // w5 es la primera palabra de xx guardada
  data.study.cards = {};
  data.study.history = [];
  const read = readBackup(JSON.stringify(asVersion(data, 6)), multi);
  assert.equal(read.fatal, null);
  assert.deepEqual(mergeBackup(stateOf(mine), read.backup), { ok: false, reason: 'idClash' });
  const before = snapshot(mine.backend);
  assert.throws(() => restoreBackup(mine.backend, read.backup, multi),
    (error) => error instanceof BackupConflictError && error.message === BACKUP_ERRORS.idClash);
  assert.deepEqual(snapshot(mine.backend), before);
  assert.equal(BACKUP_ERRORS.idClash, 'La copia tiene palabras que chocan con las de otro idioma. No se cambió nada.');
});

test('una v7 con un idioma que la app no conoce pide actualizar la app', async () => {
  assert.equal(BACKUP_ERRORS.unknownLang, 'La copia tiene un idioma que esta versión de la app no conoce. Actualiza la app y vuelve a intentarlo.');
  assert.equal((await mutate((d) => { d.words[0].lang = 'zz'; })).fatal, BACKUP_ERRORS.unknownLang);
  assert.equal((await mutate((d) => { d.study.history.push({ kind: 'quiz', lang: 'zz' }); })).fatal, BACKUP_ERRORS.unknownLang);
  assert.equal((await mutate((d) => {
    d.study.cards['w1:zz-es'] = { ...d.study.cards['w1:fr-es'], id: 'w1:zz-es', direction: 'zz-es' };
  })).fatal, BACKUP_ERRORS.unknownLang);
  // Una copia con palabras de xx en una app que solo tiene francés
  const mine = await twoLangStores();
  assert.equal(readBackup(backupOf(mine), languageRegistry).fatal, BACKUP_ERRORS.unknownLang);
  // Una palabra v7 sin idioma está dañada
  assert.equal((await mutate((d) => { delete d.words[0].lang; })).fatal, DAMAGED);
  // Una tarjeta v7 con una dirección sin idioma está dañada
  assert.equal((await mutate((d) => {
    d.study.cards['w1:rara'] = { ...d.study.cards['w1:fr-es'], id: 'w1:rara', direction: 'rara' };
  })).fatal, DAMAGED);
});

test('v7: las duplicadas se buscan por idioma', async () => {
  const mine = await twoLangStores();
  assert.equal((await mine.wordStore.saveWord({ lang: 'xx', term: 'bonjour', meaning: 'hola', fields: {} })).ok, true);
  assert.equal(readBackup(backupOf(mine), multi).fatal, null, 'bonjour en fr y en xx');
  const data = JSON.parse(backupOf(mine));
  data.words.find((w) => w.term === 'Hundo').term = 'kato'; // la misma clave que «Kato» en xx
  assert.equal(readBackup(JSON.stringify(data), multi).fatal, DAMAGED);
});

test('buildBackup → readBackup con fr y xx da los mismos datos y langs fr y xx', async () => {
  const mine = await twoLangStores();
  const read = readBackup(backupOf(mine), multi);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.langs, ['fr', 'xx']);
  assert.deepEqual(read.backup.words, mine.wordStore.getWords());
  assert.deepEqual(read.backup.study, mine.studyStore.getState());
  // Y restaurada en un navegador vacío queda idéntica
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, multi);
  assert.deepEqual(await loadedState(backend), stateOf(mine));
});

test('langs: las copias v1 a v6 son de francés; una v7 solo nombra los idiomas con datos', async () => {
  for (const version of [1, 2, 3, 4, 5, 6]) {
    const data = asVersion(JSON.parse(buildBackup({ words: [], study: emptyStudy, texts: [], build: sampleBuild(), now: NOW })), version);
    assert.deepEqual(readBackup(JSON.stringify(data), multi).backup.langs, ['fr'], `v${version}`);
  }
  const empty = readBackup(buildBackup({ words: [], study: emptyStudy, now: NOW }), multi);
  assert.deepEqual(empty.backup.langs, []);
  // Solo historial de xx (las palabras se borraron): la copia reemplaza xx
  const onlyHistory = readBackup(buildBackup({ words: [], study: { ...emptyStudy, history: [{ kind: 'quiz', lang: 'xx' }] }, now: NOW }), multi);
  assert.deepEqual(onlyHistory.backup.langs, ['xx']);
});

test('una v7 vacía no reemplaza ningún idioma', async () => {
  const mine = await twoLangStores();
  const before = stateOf(mine);
  const read = readBackup(buildBackup({ words: [], study: emptyStudy, now: NOW }), multi);
  restoreBackup(mine.backend, read.backup, multi);
  const after = await loadedState(mine.backend);
  assert.deepEqual(after.words, before.words);
  assert.deepEqual(after.study.cards, before.study.cards);
  assert.deepEqual(after.study.history, before.study.history);
});

test('el historial con entradas null o texto se lee y se mezcla sin fallar', async () => {
  const mine = await twoLangStores();
  await mine.studyStore.recordQuizAnswer(null);
  const data = JSON.parse(backupOf(await sampleStores()));
  data.study.history.push(null, 'x');
  const read = readBackup(JSON.stringify(data), multi);
  assert.equal(read.fatal, null);
  assert.deepEqual(read.backup.langs, ['fr']);
  restoreBackup(mine.backend, read.backup, multi);
  const after = await loadedState(mine.backend);
  // El null guardado cuenta como francés: se reemplaza; los de la copia se conservan
  assert.equal(after.study.history.filter((e) => e === null).length, 1);
  assert.equal(after.study.history.at(-1), 'x');
  assert.equal(after.study.history.filter((e) => e?.lang === 'xx').length, 1);
});

test('restoreWarning nombra los idiomas que se reemplazan y los que no se tocan', () => {
  const tail = ' No se puede deshacer. Si quieres conservarlos, guarda antes una copia.';
  const first = 'Se reemplazarán tus palabras, tu progreso, tus historias y tus frases.';
  const build = { progress: {}, cards: {} };
  const other = { ...fake, code: 'yy', name: 'Otra' };
  const three = registryWith(french, fake, other);
  assert.equal(restoreWarning({ texts: [], build, langs: ['fr'], keptLangs: [], languages: multi }), `${first}${tail}`);
  assert.equal(restoreWarning({ texts: [], build, langs: ['fr'], keptLangs: ['xx'], languages: multi }),
    `${first} Idiomas que se reemplazan: Francés. Prueba no se toca.${tail}`);
  assert.equal(restoreWarning({ texts: [], build, langs: ['fr'], keptLangs: ['xx', 'yy'], languages: three }),
    `${first} Idiomas que se reemplazan: Francés. Prueba y Otra no se tocan.${tail}`);
  assert.equal(restoreWarning({ texts: null, build: null, langs: ['fr', 'xx'], keptLangs: ['yy'], languages: three }),
    'Se reemplazarán tus palabras y tu progreso (esta copia no trae historias ni frases: las tuyas se mantienen).'
    + ` Idiomas que se reemplazan: Francés y Prueba. Otra no se toca.${tail}`);
  assert.equal(restoreWarning({ texts: [], build, langs: ['fr', 'xx', 'yy'], keptLangs: ['zz'], languages: three }),
    `${first} Idiomas que se reemplazan: Francés, Prueba y Otra. zz no se toca.${tail}`);
  // Una copia sin datos de ningún idioma no reemplaza ninguno
  assert.equal(restoreWarning({ texts: [], build, langs: [], keptLangs: ['fr'], languages: multi }),
    `${first} Idiomas que se reemplazan: ninguno. Francés no se toca.${tail}`);
});

test('foco 4: mergeBackup con 5000 palabras y 10 000 tarjetas tarda menos de 1 s y no pierde nada', () => {
  const wordsOf = (lang, prefix) => Array.from({ length: 5000 }, (_, i) => ({
    id: `${prefix}${i}`, lang, term: `mot ${i}`, meaning: `palabra ${i}`, exampleTerm: '', exampleMeaning: '', category: '',
    fields: lang === 'fr' ? { gender: null } : {}, needsReview: false, lemma: `mot ${i}`, createdAt: AT, updatedAt: AT,
  }));
  const cardsOf = (lang, prefix) => Object.fromEntries(Array.from({ length: 10000 }, (_, i) => {
    const card = newCard(`${prefix}${i % 5000}`, i < 5000 ? `${lang}-es` : `es-${lang}`);
    return [card.id, card];
  }));
  const historyOf = (lang, prefix) => Array.from({ length: 20000 }, (_, i) => ({
    at: AT, date: TODAY, cardId: `${prefix}${i % 5000}:${lang}-es`, wordId: `${prefix}${i % 5000}`, direction: `${lang}-es`, answer: 'good', algorithm: 'sm2',
  }));
  const current = {
    words: [...wordsOf('fr', 'old'), ...wordsOf('xx', 'x')],
    study: { cards: { ...cardsOf('fr', 'old'), ...cardsOf('xx', 'x') }, history: [...historyOf('fr', 'old'), ...historyOf('xx', 'x')], settings },
  };
  const backup = { words: wordsOf('fr', 'new'), study: { cards: cardsOf('fr', 'new'), history: historyOf('fr', 'new'), settings }, langs: ['fr'] };
  const start = performance.now();
  const merged = mergeBackup(current, backup);
  const elapsed = performance.now() - start;
  assert.equal(merged.ok, true);
  assert.equal(merged.words.length, 10000);
  assert.equal(Object.keys(merged.study.cards).length, 20000);
  assert.equal(merged.study.history.length, 40000);
  assert.equal(merged.words.filter((w) => w.lang === 'xx').length, 5000);
  assert.equal(merged.words.filter((w) => w.id.startsWith('new')).length, 5000);
  assert.ok(elapsed < 1000, `tardó ${elapsed} ms`);
});

test('si falla la segunda escritura de la restauración, todas las claves quedan como estaban', async () => {
  const mine = await twoLangStores();
  mine.backend.setItem(TEXTS_KEY, '{"schemaVersion":1,"texts":[]}');
  const before = snapshot(mine.backend);
  const read = readBackup(JSON.stringify(await v5Data()), multi);
  mine.backend.failOn = STUDY_KEY;
  assert.throws(() => restoreBackup(mine.backend, read.backup, multi), StorageError);
  assert.deepEqual(snapshot(mine.backend), before);
});

test('restaurar una v6 en francés sigue dando lo mismo que antes', async () => {
  const original = await sampleStores();
  const data = asVersion(JSON.parse(backupOf(original)), 6);
  const read = readBackup(JSON.stringify(data), languageRegistry);
  assert.equal(read.fatal, null);
  const backend = new MemoryStorage();
  restoreBackup(backend, read.backup, languageRegistry);
  assert.deepEqual(await loadedState(backend), stateOf(original));
  // Con francés guardado, lo reemplaza entero
  const mine = await sampleStores();
  await mine.wordStore.saveWord({ lang: 'fr', term: 'le pain', meaning: 'el pan', fields: { gender: 'm' } });
  restoreBackup(mine.backend, read.backup, languageRegistry);
  assert.deepEqual(await loadedState(mine.backend), stateOf(original));
});
