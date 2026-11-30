import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuizPrefs, QUIZ_PREFS_KEY } from '../js/lib/quiz-prefs.js';

const memory = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
};

test('la clave del ajuste del quiz', () => {
  assert.equal(QUIZ_PREFS_KEY, 'app-frances-quiz');
});

test('por defecto el pinyin de la pregunta se ve siempre', () => {
  assert.deepEqual(createQuizPrefs(memory()).load(), { questionPinyin: 'always' });
});

test('lo guardado se recuerda al volver a abrir la app', () => {
  const backend = memory();
  createQuizPrefs(backend).save({ questionPinyin: 'after' });
  assert.deepEqual(createQuizPrefs(backend).load(), { questionPinyin: 'after' });
});

test('datos dañados o un valor raro vuelven a «siempre»', () => {
  for (const raw of ['{no', 'null', '{"questionPinyin":"nunca"}']) {
    assert.deepEqual(createQuizPrefs(memory({ [QUIZ_PREFS_KEY]: raw })).load(), { questionPinyin: 'always' }, raw);
  }
});

test('un almacenamiento bloqueado no rompe al leer ni al guardar', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  const prefs = createQuizPrefs(broken);
  assert.deepEqual(prefs.load(), { questionPinyin: 'always' });
  assert.doesNotThrow(() => prefs.save({ questionPinyin: 'after' }));
});
