import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStudyStore, validateSettings, migrateSettings, toStoredSettings, langOfEntry, STUDY_KEY, DEFAULT_SETTINGS,
} from '../js/lib/study-storage.js';
import { StorageError, STORAGE_KEY } from '../js/lib/storage.js';
import { newCard, review } from '../js/lib/scheduler.js';
import { buildQueue } from '../js/lib/queue.js';

// Imita localStorage en memoria; cuenta las escrituras y failWith hace fallar el próximo setItem
class MemoryStorage {
  constructor(initial = {}) {
    this.data = new Map(Object.entries(initial));
    this.failWith = null;
    this.writes = 0;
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
    this.writes += 1;
    this.data.set(key, String(value));
  }
}

const NOW = new Date('2026-11-23T10:00:00.000Z');
const TODAY = '2026-11-23';
const makeStore = (backend = new MemoryStorage()) => createStudyStore(backend, { now: () => NOW });
const saved = (backend) => JSON.parse(backend.getItem(STUDY_KEY));
const quotaError = () => Object.assign(new Error('lleno'), { name: 'QuotaExceededError' });
const NEW_PER_DAY_ERROR = 'Escribe un número entero entre 0 y 100.';
// Así se guardan los ajustes por defecto: con la dirección de antes, que entiende la versión anterior
const STORED_DEFAULTS = { ...DEFAULT_SETTINGS, direction: 'fr-es' };

// Validación de los ajustes de la versión anterior de la app (antes de la Etapa 18): lo que
// escribe la nueva tiene que pasarla, o una pestaña vieja abierta lo daría por dañado
function oldCodeAccepts(settings) {
  return ['sm2', 'leitner'].includes(settings.algorithm) && ['fr-es', 'es-fr'].includes(settings.direction)
    && Number.isInteger(settings.newPerDay) && settings.newPerDay >= 0 && settings.newPerDay <= 100
    && typeof (settings.requireAccents ?? false) === 'boolean';
}

function reviewed(wordId, answer) {
  const card = review(newCard(wordId, 'fr-es'), answer, TODAY, NOW.toISOString());
  const entry = {
    at: NOW.toISOString(), date: TODAY, cardId: card.id, wordId, direction: 'fr-es', answer, algorithm: 'sm2',
  };
  return { card, entry };
}

test('la clave y los ajustes por defecto', () => {
  assert.equal(STUDY_KEY, 'app-frances-study');
  assert.notEqual(STUDY_KEY, STORAGE_KEY);
  assert.deepEqual(DEFAULT_SETTINGS, { algorithm: 'sm2', direction: 'to-es', newPerDay: 10, requireAccents: false });
});

test('la primera carga da un estado vacío con los ajustes por defecto y lo guarda', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  const loaded = await store.load();
  assert.deepEqual(loaded, { cards: {}, history: [], settings: DEFAULT_SETTINGS, corruptBackupKey: null });
  assert.deepEqual(store.getState(), { cards: {}, history: [], settings: DEFAULT_SETTINGS });
  assert.deepEqual(saved(backend), { schemaVersion: 1, cards: {}, history: [], settings: STORED_DEFAULTS });
});

test('recordReview guarda la tarjeta y la entrada del historial en una sola escritura', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const writesBefore = backend.writes;
  const { card, entry } = reviewed('w1', 'good');
  await store.recordReview(card, entry);
  assert.equal(backend.writes - writesBefore, 1);
  assert.deepEqual(saved(backend).cards, { 'w1:fr-es': card });
  assert.deepEqual(saved(backend).history, [entry]);
  assert.deepEqual(store.getState().cards, { 'w1:fr-es': card });
  assert.deepEqual(store.getState().history, [entry]);
});

test('validateSettings acepta valores correctos y convierte el número', () => {
  assert.deepEqual(validateSettings({ algorithm: 'leitner', direction: 'from-es', newPerDay: '5' }),
    { ok: true, errors: {}, settings: { algorithm: 'leitner', direction: 'from-es', newPerDay: 5, requireAccents: false } });
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, direction: 'to-es' }).ok, true);
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, newPerDay: 0 }).ok, true);
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, newPerDay: '100' }).ok, true);
});

test('validateSettings rechaza nuevas por día que no sean un entero de 0 a 100', () => {
  for (const newPerDay of ['7.5', '-1', '', '101', 7.5, 'diez', null]) {
    const result = validateSettings({ ...DEFAULT_SETTINGS, newPerDay });
    assert.equal(result.ok, false, `debería rechazar ${JSON.stringify(newPerDay)}`);
    assert.equal(result.errors.newPerDay, NEW_PER_DAY_ERROR);
  }
});

test('validateSettings rechaza algoritmo o dirección desconocidos', () => {
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, algorithm: 'x' }).errors.algorithm, 'Elige un algoritmo.');
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, direction: 'x' }).errors.direction, 'Elige una dirección.');
  // Las direcciones de tarjeta ya no son ajustes válidos (se migran al cargar)
  assert.equal(validateSettings({ ...DEFAULT_SETTINGS, direction: 'fr-es' }).errors.direction, 'Elige una dirección.');
});

test('saveSettings guarda ajustes válidos', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const result = await store.saveSettings({ algorithm: 'leitner', direction: 'from-es', newPerDay: '20' });
  assert.deepEqual(result, { ok: true });
  const expected = { algorithm: 'leitner', direction: 'from-es', newPerDay: 20, requireAccents: false };
  assert.deepEqual(store.getState().settings, expected);
  assert.deepEqual(saved(backend).settings, { ...expected, direction: 'es-fr' });
});

test('saveSettings rechaza ajustes inválidos sin guardar ni cambiar nada', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const writesBefore = backend.writes;
  for (const newPerDay of ['7.5', '-1', '', '101']) {
    const result = await store.saveSettings({ ...DEFAULT_SETTINGS, newPerDay });
    assert.deepEqual(result, { ok: false, errors: { newPerDay: NEW_PER_DAY_ERROR } });
  }
  const bad = await store.saveSettings({ ...DEFAULT_SETTINGS, algorithm: 'x' });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.algorithm, 'Elige un algoritmo.');
  assert.equal(backend.writes, writesBefore);
  assert.deepEqual(store.getState().settings, DEFAULT_SETTINGS);
});

test('si los datos están dañados, los copia aparte y empieza vacío', async () => {
  for (const raw of ['{ "cards": roto', JSON.stringify({ schemaVersion: 1, cards: [], history: 'no' })]) {
    const backend = new MemoryStorage({ [STUDY_KEY]: raw });
    const loaded = await makeStore(backend).load();
    const key = `app-frances-study-corrupt-${NOW.toISOString()}`;
    assert.equal(loaded.corruptBackupKey, key);
    assert.equal(backend.getItem(key), raw);
    assert.deepEqual(loaded.cards, {});
    assert.deepEqual(loaded.history, []);
    assert.deepEqual(saved(backend), { schemaVersion: 1, cards: {}, history: [], settings: STORED_DEFAULTS });
  }
});

test('sin espacio: StorageError «quota» y el estado no cambia', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const before = backend.getItem(STUDY_KEY);
  const { card, entry } = reviewed('w1', 'good');

  backend.failWith = quotaError();
  await assert.rejects(store.recordReview(card, entry),
    (error) => error instanceof StorageError && error.code === 'quota');
  assert.deepEqual(store.getState(), { cards: {}, history: [], settings: DEFAULT_SETTINGS });
  assert.equal(backend.getItem(STUDY_KEY), before);

  backend.failWith = quotaError();
  await assert.rejects(store.saveSettings({ ...DEFAULT_SETTINGS, newPerDay: 3 }),
    (error) => error instanceof StorageError && error.code === 'quota');
  assert.deepEqual(store.getState().settings, DEFAULT_SETTINGS);
});

test('si no se puede leer el almacenamiento, load avisa con StorageError', async () => {
  const backend = { getItem() { throw new Error('SecurityError'); }, setItem() {} };
  await assert.rejects(makeStore(backend).load(),
    (error) => error instanceof StorageError && error.code === 'unavailable');
});

function storageEvent(key) {
  const event = new Event('storage');
  Object.defineProperty(event, 'key', { value: key });
  return event;
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('watchExternalChanges recarga cuando otra copia de la app guarda el estudio', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const target = new EventTarget();
  let changes = 0;
  store.watchExternalChanges(target, () => { changes += 1; });

  const other = makeStore(backend);
  await other.load();
  const { card, entry } = reviewed('w1', 'good');
  await other.recordReview(card, entry);

  target.dispatchEvent(storageEvent(STUDY_KEY));
  await tick();
  assert.equal(changes, 1);
  assert.deepEqual(store.getState().cards, { 'w1:fr-es': card });

  target.dispatchEvent(storageEvent(null)); // null = se borró todo
  await tick();
  assert.equal(changes, 2);
});

test('watchExternalChanges ignora cambios de otras claves (también las palabras)', async () => {
  const store = makeStore();
  await store.load();
  const target = new EventTarget();
  let changes = 0;
  store.watchExternalChanges(target, () => { changes += 1; });
  target.dispatchEvent(storageEvent(STORAGE_KEY));
  target.dispatchEvent(storageEvent('otra-clave'));
  await tick();
  assert.equal(changes, 0);
});

test('cerrar y reabrir a mitad de la sesión: mismo progreso y misma cola, sin nuevas extra', async () => {
  const backend = new MemoryStorage();
  const words = Array.from({ length: 8 }, (_, i) => ({ id: `w${i + 1}`, lang: 'fr', term: `mot ${i + 1}`, meaning: `palabra ${i + 1}` }));
  const first = makeStore(backend);
  await first.load();
  await first.saveSettings({ ...DEFAULT_SETTINGS, newPerDay: '5' });

  const settings = first.getState().settings;
  const initial = buildQueue({ words, cards: {}, settings, today: TODAY, lang: 'fr' });
  assert.deepEqual(initial.map((item) => item.wordId), ['w1', 'w2', 'w3', 'w4', 'w5']);

  // Repasa 3 de las 5 tarjetas; una con «Otra vez» vuelve hoy
  for (const [wordId, answer] of [['w1', 'again'], ['w2', 'good'], ['w3', 'easy']]) {
    const { card, entry } = reviewed(wordId, answer);
    await first.recordReview(card, entry);
  }
  const before = first.getState();
  const queueBefore = buildQueue({ words, cards: before.cards, settings: before.settings, today: TODAY, lang: 'fr' });

  // «Reabrir la app»: otro almacén sobre el mismo backend
  const second = makeStore(backend);
  const loaded = await second.load();
  assert.equal(loaded.corruptBackupKey, null);
  assert.deepEqual(loaded.cards, before.cards);
  assert.deepEqual(loaded.settings, { ...DEFAULT_SETTINGS, newPerDay: 5 });
  assert.equal(loaded.history.length, 3);
  assert.deepEqual(loaded.history.map(({ date, answer, algorithm }) => ({ date, answer, algorithm })), [
    { date: TODAY, answer: 'again', algorithm: 'sm2' },
    { date: TODAY, answer: 'good', algorithm: 'sm2' },
    { date: TODAY, answer: 'easy', algorithm: 'sm2' },
  ]);

  const queueAfter = buildQueue({ words, cards: loaded.cards, settings: loaded.settings, today: TODAY, lang: 'fr' });
  assert.deepEqual(queueAfter, queueBefore);
  assert.deepEqual(queueAfter.map((item) => item.wordId), ['w4', 'w5', 'w1']);
});

// --- Quiz (Etapa 4) ---
const quizEntry = (fields = {}) => ({
  kind: 'quiz', at: NOW.toISOString(), date: TODAY, wordId: 'w1', mode: 'write', correct: true, accentOnly: false, ...fields,
});

test('recordQuizAnswer guarda la entrada en una sola escritura y no toca las tarjetas', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const { card, entry } = reviewed('w1', 'good');
  await store.recordReview(card, entry);
  const writesBefore = backend.writes;
  const quiz = quizEntry({ mode: 'dictation', correct: false, accentOnly: true });
  await store.recordQuizAnswer(quiz);
  assert.equal(backend.writes - writesBefore, 1);
  assert.deepEqual(saved(backend).history, [entry, quiz]);
  assert.deepEqual(saved(backend).cards, { 'w1:fr-es': card });
  assert.deepEqual(store.getState().history, [entry, quiz]);
  assert.deepEqual(store.getState().cards, { 'w1:fr-es': card });
});

test('recordQuizAnswer sin espacio: StorageError «quota» y nada cambia', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  const before = backend.getItem(STUDY_KEY);
  backend.failWith = quotaError();
  await assert.rejects(store.recordQuizAnswer(quizEntry()),
    (error) => error instanceof StorageError && error.code === 'quota');
  assert.deepEqual(store.getState().history, []);
  assert.equal(backend.getItem(STUDY_KEY), before);
});

test('un documento guardado sin requireAccents carga con false y no se trata como dañado', async () => {
  const old = { schemaVersion: 1, cards: {}, history: [], settings: { algorithm: 'leitner', direction: 'es-fr', newPerDay: 7 } };
  const backend = new MemoryStorage({ [STUDY_KEY]: JSON.stringify(old) });
  const loaded = await makeStore(backend).load();
  assert.equal(loaded.corruptBackupKey, null);
  // La v1 guardaba la dirección de la tarjeta: se migra a la genérica
  assert.deepEqual(loaded.settings, { algorithm: 'leitner', direction: 'from-es', newPerDay: 7, requireAccents: false });
});

test('saveSettings mezcla: «Exigir acentos» y los ajustes de Estudiar no se borran entre sí', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  assert.deepEqual(await store.saveSettings({ requireAccents: true }), { ok: true });
  assert.deepEqual(store.getState().settings, { ...DEFAULT_SETTINGS, requireAccents: true });
  // Lo que envía la ventana de ajustes de Estudiar (sin requireAccents)
  assert.deepEqual(await store.saveSettings({ algorithm: 'leitner', direction: 'from-es', newPerDay: '3' }), { ok: true });
  const expected = { algorithm: 'leitner', direction: 'from-es', newPerDay: 3, requireAccents: true };
  assert.deepEqual(store.getState().settings, expected);
  assert.deepEqual(saved(backend).settings, { ...expected, direction: 'es-fr' });
});

test('requireAccents tiene que ser verdadero o falso', async () => {
  assert.deepEqual(validateSettings({ ...DEFAULT_SETTINGS, requireAccents: 'sí' }).errors,
    { requireAccents: 'Elige si se exigen acentos.' });
  const store = makeStore();
  await store.load();
  assert.deepEqual(await store.saveSettings({ requireAccents: 'sí' }),
    { ok: false, errors: { requireAccents: 'Elige si se exigen acentos.' } });
  assert.deepEqual(store.getState().settings, DEFAULT_SETTINGS);
});

// --- Etapa 18: dirección genérica en memoria, la de antes en lo guardado ---

test('migrateSettings pasa la dirección de la tarjeta a la genérica y deja el resto igual', () => {
  const base = { algorithm: 'leitner', newPerDay: 4, requireAccents: true };
  assert.deepEqual(migrateSettings({ ...base, direction: 'fr-es' }), { ...base, direction: 'to-es' });
  assert.deepEqual(migrateSettings({ ...base, direction: 'es-fr' }), { ...base, direction: 'from-es' });
  assert.deepEqual(migrateSettings({ ...base, direction: 'to-es' }), { ...base, direction: 'to-es' });
  assert.deepEqual(migrateSettings({ ...base, direction: 'zz' }), { ...base, direction: 'zz' });
  // Sin requireAccents (antes de la Etapa 4) sigue sin él: lo completa validateSettings
  assert.deepEqual(migrateSettings({ algorithm: 'sm2', direction: 'es-fr', newPerDay: 7 }),
    { algorithm: 'sm2', direction: 'from-es', newPerDay: 7 });
});

test('toStoredSettings vuelve a la dirección de antes y deja el resto igual', () => {
  const base = { algorithm: 'leitner', newPerDay: 4, requireAccents: true };
  assert.deepEqual(toStoredSettings({ ...base, direction: 'to-es' }), { ...base, direction: 'fr-es' });
  assert.deepEqual(toStoredSettings({ ...base, direction: 'from-es' }), { ...base, direction: 'es-fr' });
  for (const direction of ['to-es', 'from-es']) {
    assert.deepEqual(migrateSettings(toStoredSettings({ ...base, direction })), { ...base, direction });
  }
});

// Un documento guardado real: ajustes con 'es-fr', tarjetas de las dos direcciones e historial de estudio y quiz
function v1Doc() {
  const good = reviewed('w1', 'good');
  const back = review(newCard('w2', 'es-fr'), 'hard', TODAY, NOW.toISOString());
  return {
    schemaVersion: 1,
    cards: { [good.card.id]: good.card, [back.id]: back },
    history: [good.entry, quizEntry({ wordId: 'w2' })],
    settings: { algorithm: 'leitner', direction: 'es-fr', newPerDay: 7, requireAccents: true },
  };
}

test('Foco 1: un estudio guardado con es-fr se carga como from-es, sin perder nada y sin escribir', async () => {
  const old = v1Doc();
  const raw = JSON.stringify(old);
  const backend = new MemoryStorage({ [STUDY_KEY]: raw });
  const loaded = await makeStore(backend).load();
  assert.equal(loaded.corruptBackupKey, null);
  assert.deepEqual(loaded.settings, { algorithm: 'leitner', direction: 'from-es', newPerDay: 7, requireAccents: true });
  assert.deepEqual(loaded.cards, old.cards);
  assert.deepEqual(loaded.history, old.history);
  // Cargar no escribe nada: lo guardado queda idéntico y sin copias aparte
  assert.equal(backend.writes, 0);
  assert.equal(backend.getItem(STUDY_KEY), raw);
  assert.deepEqual([...backend.data.keys()], [STUDY_KEY]);
});

test('Foco 1: un estudio sin schemaVersion también se carga', async () => {
  const { schemaVersion, ...old } = v1Doc();
  assert.equal(schemaVersion, 1);
  const backend = new MemoryStorage({ [STUDY_KEY]: JSON.stringify(old) });
  const loaded = await makeStore(backend).load();
  assert.equal(loaded.corruptBackupKey, null);
  assert.equal(loaded.settings.direction, 'from-es');
  assert.deepEqual(loaded.cards, old.cards);
});

test('Foco 1: tras guardar to-es, lo guardado sigue en schemaVersion 1 con fr-es', async () => {
  const backend = new MemoryStorage({ [STUDY_KEY]: JSON.stringify(v1Doc()) });
  const store = makeStore(backend);
  await store.load();
  assert.deepEqual(await store.saveSettings({ direction: 'to-es' }), { ok: true });
  assert.equal(store.getState().settings.direction, 'to-es');
  const stored = saved(backend);
  assert.equal(stored.schemaVersion, 1);
  assert.deepEqual(stored.settings, { algorithm: 'leitner', direction: 'fr-es', newPerDay: 7, requireAccents: true });
});

test('Foco 1: lo que escribe la app nueva lo acepta la versión anterior (pestañas abiertas)', async () => {
  const backend = new MemoryStorage();
  const store = makeStore(backend);
  await store.load();
  assert.ok(oldCodeAccepts(saved(backend).settings), 'primera carga');
  for (const input of [{ direction: 'from-es' }, { direction: 'to-es', algorithm: 'leitner', newPerDay: '0' }, { requireAccents: true }]) {
    await store.saveSettings(input);
    const stored = saved(backend);
    assert.equal(stored.schemaVersion, 1);
    assert.ok(oldCodeAccepts(stored.settings), JSON.stringify(input));
    // Solo cambia cómo se escribe la dirección: el resto es igual que en memoria
    assert.deepEqual(stored.settings, toStoredSettings(store.getState().settings));
  }
  const { card, entry } = reviewed('w1', 'good');
  await store.recordReview(card, entry);
  await store.recordQuizAnswer(quizEntry());
  assert.ok(oldCodeAccepts(saved(backend).settings), 'tras repasar y responder el quiz');
});

test('Foco 1: una dirección desconocida sigue yendo a datos dañados, como hoy', async () => {
  const raw = JSON.stringify({ ...v1Doc(), settings: { algorithm: 'sm2', direction: 'zz', newPerDay: 10 } });
  const backend = new MemoryStorage({ [STUDY_KEY]: raw });
  const loaded = await makeStore(backend).load();
  const key = `app-frances-study-corrupt-${NOW.toISOString()}`;
  assert.equal(loaded.corruptBackupKey, key);
  assert.equal(backend.getItem(key), raw);
  assert.deepEqual(loaded.cards, {});
});

test('langOfEntry: el idioma de una entrada del historial', () => {
  assert.equal(langOfEntry({ kind: 'quiz' }), 'fr');
  assert.equal(langOfEntry({ direction: 'es-xx' }), 'xx');
  assert.equal(langOfEntry({ direction: 'fr-es' }), 'fr');
  assert.equal(langOfEntry({ kind: 'quiz', lang: 'xx' }), 'xx');
  assert.equal(langOfEntry({ direction: 'fr-es', lang: 'xx' }), 'xx');
  assert.equal(langOfEntry({ direction: 'rara' }), 'fr');
});

test('langOfEntry no falla con entradas que no son objetos (historial raro de una copia)', () => {
  assert.equal(langOfEntry(null), 'fr');
  assert.equal(langOfEntry(undefined), 'fr');
  assert.equal(langOfEntry('x'), 'fr');
  assert.equal(langOfEntry(5), 'fr');
});
