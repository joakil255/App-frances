import { test } from 'node:test';
import assert from 'node:assert/strict';
import { german } from '../js/lang/de.js';
import { french } from '../js/lang/fr.js';
import { validateWord, filterWords } from '../js/lib/words.js';

const T = { requireAccents: false };
const E = { requireAccents: true };
const word = (term, gender, plural = null, extra = {}) => ({
  lang: 'de', term, meaning: 'x', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false,
  fields: { gender, plural }, ...extra,
});
const check = (term, gender, plural = null, existingWords = []) => validateWord(word(term, gender, plural), { language: german, existingWords });

test('metadatos del alemán', () => {
  assert.equal(german.code, 'de');
  assert.equal(german.name, 'Alemán');
  assert.equal(german.htmlLang, 'de');
  assert.equal(german.voiceLang, 'de-DE');
  assert.equal(german.adjectiveFem, 'alemana');
  assert.deepEqual(german.deck, { url: 'data/de-deck.json', name: '20 palabras A1-A2' });
  assert.deepEqual(german.fieldKeys, ['gender', 'plural']);
  assert.deepEqual(german.formFields, [
    { key: 'gender', label: 'Género', kind: 'choice', options: [
      { value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: 'n', label: 'Neutro' }, { value: '', label: 'Sin género' }] },
    { key: 'plural', label: 'Plural (opcional)', kind: 'text', display: 'Plural' },
  ]);
  assert.deepEqual(german.formHints, { accent: 'la diéresis o la ß', case: 'la mayúscula' });
  assert.equal(german.exactLabel, 'Exigir diéresis, ß y mayúsculas');
  assert.equal(german.exactHelp, 'Si no las exiges, «Hauser» por «Häuser» o «haus» por «Haus» cuenta como acierto, con un aviso.');
  assert.equal(german.collator.resolvedOptions().sensitivity, 'base');
});

test('normalizeTerm: artículo en minúscula, espacios juntos, mayúscula y NFC', () => {
  assert.equal(german.normalizeTerm('  Der   Hund '), 'der Hund');
  assert.equal(german.normalizeTerm('Haus'), 'Haus');
  const nfd = 'Ha' + String.fromCharCode(0x308) + 'user';
  assert.notEqual(nfd, 'Häuser');
  assert.equal(german.normalizeTerm(nfd), 'Häuser');
});

test('validateWord: palabras válidas', () => {
  for (const [term, gender] of [['der Hund', 'm'], ['die Katze', 'f'], ['das Haus', 'n'], ['die Eltern', null], ['essen', null]]) {
    assert.deepEqual(check(term, gender).errors, {}, term);
  }
  assert.equal(check('das Haus', 'n', 'die Häuser').ok, true);
});

test('validateWord: errores exactos', () => {
  assert.equal(check('Hund', 'm').errors.term, 'Con género, escribe el artículo: der (masculino), die (femenino) o das (neutro).');
  assert.equal(check('die Hund', 'm').errors.gender, '«die» es femenino: cambia el género o el artículo.');
  assert.equal(check('das Hund', 'm').errors.gender, '«das» es neutro: cambia el género o el artículo.');
  assert.equal(check('der Katze', 'f').errors.gender, '«der» es masculino: cambia el género o el artículo.');
  assert.equal(check('der hund', 'm').errors.term, 'En alemán los sustantivos van con mayúscula: der Hund.');
  const plural = 'El plural lleva «die» y mayúscula: die Häuser.';
  assert.equal(check('das Haus', 'n', 'Häuser').errors.plural, plural);
  assert.equal(check('das Haus', 'n', 'die häuser').errors.plural, plural);
  assert.equal(check('das Haus', 'n', 'die Häuser').errors.plural, undefined);
  assert.equal(check('das Haus', 'x').errors.gender, 'El género debe ser masculino, femenino, neutro o sin género.');
});

test('cleanFields', () => {
  assert.deepEqual(german.cleanFields({ gender: '', plural: '  ' }), { gender: null, plural: null });
  assert.deepEqual(german.cleanFields({}), { gender: null, plural: null });
  assert.deepEqual(german.cleanFields({ gender: 'n', plural: 'Die  Häuser' }), { gender: 'n', plural: 'die Häuser' });
  assert.deepEqual(german.cleanFields({ gender: 'n', plural: 'Häuser' }), { gender: 'n', plural: 'Häuser' });
});

test('duplicados: el artículo cuenta y las mayúsculas del sustantivo también', () => {
  assert.notEqual(german.duplicateKey('der See'), german.duplicateKey('die See'));
  assert.notEqual(german.duplicateKey('die Weise'), german.duplicateKey('weise'));
  assert.equal(german.duplicateKey('Der Hund'), german.duplicateKey('der Hund'));
  const existing = [word('der Hund', 'm', null, { id: 1 })];
  assert.equal(check('der Hund', 'm', null, existing).errors.term, '«der Hund» ya está en tu lista.');
  const inFrench = [{ ...word('der Hund', 'm'), id: 1, lang: 'fr' }];
  assert.equal(check('der Hund', 'm', null, inFrench).ok, true);
});

test('lemmaOf y sortKey', () => {
  assert.equal(german.lemmaOf('der Hund', { gender: 'm' }), 'Hund');
  assert.equal(german.lemmaOf('essen', { gender: null }), 'essen');
  assert.equal(german.sortKey('das Auto'), 'Auto');
});

test('búsqueda: ß, diéresis y mayúsculas', () => {
  const words = [word('die Straße', 'f', 'die Straßen'), word('das Haus', 'n', 'die Häuser')];
  const find = (query) => filterWords(words, { query }, german).map((w) => w.term);
  for (const q of ['strasse', 'straßen']) assert.deepEqual(find(q), ['die Straße'], q);
  for (const q of ['hauser', 'haeuser', 'HÄUSER']) assert.deepEqual(find(q), ['das Haus'], q);
  assert.deepEqual(filterWords(words, { gender: 'n' }, german).map((w) => w.term), ['das Haus']);
});

test('checkAnswer', () => {
  const RIGHT = { correct: true, accentOnly: false };
  const WRONG = { correct: false, accentOnly: false };
  const c = german.checkAnswer;
  assert.deepEqual(c('der Hund', 'der Hund', T), RIGHT);
  assert.deepEqual(c('Der Hund', 'der Hund', E), RIGHT);
  assert.deepEqual(c('der hund', 'der Hund', T), { correct: true, accentOnly: true, formHint: 'case' });
  assert.deepEqual(c('der hund', 'der Hund', E), { correct: false, accentOnly: true, formHint: 'case' });
  assert.equal(c('Essen', 'essen', T).formHint, 'case');
  assert.deepEqual(c('die Haeuser', 'die Häuser', E), RIGHT);
  assert.deepEqual(c('die Strasse', 'die Straße', E), RIGHT);
  assert.deepEqual(c('die Hauser', 'die Häuser', T), { correct: true, accentOnly: true, formHint: 'accent' });
  assert.deepEqual(c('die Strase', 'die Straße', E), { correct: false, accentOnly: true, formHint: 'accent' });
  assert.equal(c('die hauser', 'die Häuser', T).formHint, 'accent');
  assert.deepEqual(c('der Katze', 'die Katze', T), WRONG);
  assert.deepEqual(c('', 'der Hund', T), WRONG);
  // ß y «ss» tecleado se tratan igual cuando falta la diéresis
  const ACCENT = { correct: true, accentOnly: true, formHint: 'accent' };
  assert.deepEqual(c('Das Madchen heisst Mia.', 'Das Mädchen heißt Mia.', T), ACCENT);
  assert.deepEqual(c('Der Apfel ist sehr suss.', 'Der Apfel ist sehr süß.', T), ACCENT);
  assert.deepEqual(c('die Fusse', 'die Füße', T), ACCENT);
  assert.deepEqual(c('Grosse', 'Größe', T), ACCENT);
  assert.deepEqual(c('Grosse', 'Größe', E), { ...ACCENT, correct: false });
  assert.deepEqual(c('der Hund.', 'der Hund', E), RIGHT);
});

test('plural: límite y artículo en cualquier caso', () => {
  assert.equal(german.cleanFields({ gender: 'm', plural: 'DIE Hunde' }).plural, 'die Hunde');
  const long = `die ${'A'.repeat(197)}`;
  assert.equal(check('der Hund', 'm', long).errors.plural, undefined);
  assert.equal(check('der Hund', 'm', `${long}A`).errors.plural, 'Máximo 200 caracteres.');
});

test('csv del alemán', () => {
  assert.equal(german.csv.term, 'aleman');
  assert.equal(german.csv.meaning, 'espanol');
  assert.equal(german.csv.exampleTerm, 'ejemplo_aleman');
  assert.equal(german.csv.exampleMeaning, 'ejemplo_espanol');
  assert.deepEqual(german.csv.fields.map((f) => f.column), ['genero', 'plural']);
  const [gender, plural] = german.csv.fields;
  assert.equal(gender.parse('Neutro').value, 'n');
  assert.equal(gender.parse('masculino').value, 'm');
  assert.equal(gender.parse('F').value, 'f');
  assert.equal(gender.parse('').value, null);
  assert.equal(gender.parse('x').problem, 'El género debe ser m, f, n o estar vacío.');
  assert.equal(plural.parse(' die  Häuser ').value, 'die Häuser');
  assert.equal(plural.parse('').value, null);
  assert.equal(plural.format(null), '');
  assert.equal(plural.format('die Häuser'), 'die Häuser');
});

test('el francés no cambia', () => {
  assert.equal(french.checkAnswer('ete', 'été', T).formHint, undefined);
});

// Editar una palabra alemana y vaciar el plural guarda plural: null
test('vaciar el plural al editar guarda null', async () => {
  const { createWordStore } = await import('../js/lib/storage.js');
  const { languageRegistry } = await import('../js/lang/index.js');
  const data = new Map();
  const backend = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
  let n = 0;
  const store = createWordStore(backend, { initialWords: [], languages: languageRegistry, makeId: () => `id-${++n}` });
  await store.load();
  const base = { lang: 'de', term: 'das Haus', meaning: 'la casa', category: '', exampleTerm: '', exampleMeaning: '', needsReview: false };
  const first = await store.saveWord({ ...base, fields: { gender: 'n', plural: 'die Häuser' } });
  assert.equal(first.ok, true);
  assert.equal(first.word.fields.plural, 'die Häuser');
  const second = await store.saveWord({ ...base, fields: { gender: 'n', plural: '' } }, first.word.id);
  assert.equal(second.ok, true);
  assert.equal(second.word.fields.plural, null);
});
