import { test } from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_WORDS } from '../js/data/initial-words.js';
import { validateWord } from '../js/lib/words.js';
import { french, duplicateKey } from '../js/lang/fr.js';

const CATEGORIES = ['Saludos', 'Familia', 'Casa', 'Comida', 'Tiempo', 'Verbos'];

test('la lista inicial tiene 60 palabras, 10 por categoría', () => {
  assert.equal(INITIAL_WORDS.length, 60);
  for (const category of CATEGORIES) {
    assert.equal(INITIAL_WORDS.filter((w) => w.category === category).length, 10, category);
  }
});

test('cada palabra inicial es válida y tiene ejemplo con traducción', () => {
  for (const word of INITIAL_WORDS) {
    const { ok, errors } = validateWord(word, { language: french });
    assert.ok(ok, `${word.term}: ${JSON.stringify(errors)}`);
    assert.ok(word.exampleTerm && word.exampleMeaning, `${word.term}: falta el ejemplo`);
  }
});

test('ids únicos con prefijo seed- y sin palabras duplicadas', () => {
  const ids = INITIAL_WORDS.map((w) => w.id);
  assert.ok(ids.every((id) => /^seed-[a-z0-9-]+$/.test(id)), 'id con formato incorrecto');
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(INITIAL_WORDS.map((w) => duplicateKey(w.term))).size, INITIAL_WORDS.length);
});

test('saludos y verbos no tienen género; los sustantivos de familia, casa y comida sí', () => {
  for (const word of INITIAL_WORDS) {
    if (['Saludos', 'Verbos'].includes(word.category)) assert.equal(word.fields.gender, null, word.term);
    if (['Familia', 'Casa', 'Comida'].includes(word.category)) assert.ok(word.fields.gender, `${word.term} sin género`);
  }
});

test('las palabras iniciales ya están normalizadas (lo guardado = lo escrito)', () => {
  for (const word of INITIAL_WORDS) {
    const { word: clean } = validateWord(word, { language: french });
    for (const field of ['term', 'meaning', 'exampleTerm', 'exampleMeaning', 'category']) {
      assert.equal(word[field], clean[field], `${word.id}.${field}`);
    }
    assert.equal(typeof word.needsReview, 'boolean', word.id);
  }
});

test('las palabras iniciales están en el esquema 3, en francés', () => {
  for (const word of INITIAL_WORDS) {
    assert.equal(word.lang, 'fr', word.id);
    assert.deepEqual(Object.keys(word.fields), ['gender'], word.id);
    assert.equal(word.fr, undefined, word.id);
  }
});
