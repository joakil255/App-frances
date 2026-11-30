import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUIZ_LENGTH, MODES, MODE_MESSAGES, modeStatus, pickQuizWords, buildChoiceOptions, expectedAnswer, summarizeQuiz,
  pickDirection, dictationText,
} from '../js/lib/quiz.js';
import { chinese } from '../js/lang/zh.js';
import { french } from '../js/lang/fr.js';
import { normalizeAnswer } from '../js/lib/answer-check.js';

// Azar predecible: devuelve los valores de la lista en bucle
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const word = (n, extra = {}) => ({
  id: `w${n}`, lang: 'fr', term: `le mot ${n}`, meaning: `la palabra ${n}`, exampleTerm: `Phrase ${n}.`, exampleMeaning: `Frase ${n}.`,
  fields: { gender: 'm' }, ...extra,
});
const makeWords = (n) => Array.from({ length: n }, (_, i) => word(i + 1));
const cardFor = (wordId, direction) => ({ [`${wordId}:${direction}`]: { id: `${wordId}:${direction}`, wordId, direction } });
const ids = (list) => list.map((w) => w.id);

test('constantes del quiz', () => {
  assert.equal(QUIZ_LENGTH, 10);
  assert.deepEqual(MODES, ['choice', 'write', 'dictation']);
});

test('QZ1: las estudiadas (en cualquier dirección) salen antes que las demás', () => {
  const words = makeWords(8);
  const cards = { ...cardFor('w5', 'fr-es'), ...cardFor('w6', 'es-fr') };
  for (const random of [seq(0), seq(0.99), seq(0.3, 0.7, 0.1)]) {
    const picked = pickQuizWords({ words, cards, mode: 'write', random });
    assert.deepEqual(new Set(ids(picked).slice(0, 2)), new Set(['w5', 'w6']));
  }
});

test('QZ2: si faltan estudiadas se completa con las demás hasta 10', () => {
  const words = makeWords(12);
  const cards = { ...cardFor('w2', 'fr-es'), ...cardFor('w7', 'fr-es'), ...cardFor('w11', 'es-fr') };
  const picked = pickQuizWords({ words, cards, mode: 'choice', random: seq(0.42, 0.13, 0.77) });
  assert.equal(picked.length, 10);
  assert.deepEqual(new Set(ids(picked).slice(0, 3)), new Set(['w2', 'w7', 'w11']));
});

test('QZ3: sin repetir; con menos de 10 palabras la sesión es más corta', () => {
  const picked = pickQuizWords({ words: makeWords(6), cards: {}, mode: 'write', random: seq(0.5, 0.2) });
  assert.equal(picked.length, 6);
  assert.equal(new Set(ids(picked)).size, 6);
  const many = pickQuizWords({ words: makeWords(30), cards: {}, mode: 'write', random: seq(0.9, 0.1) });
  assert.equal(new Set(ids(many)).size, 10);
});

test('QZ3: el azar cambia el orden', () => {
  const words = makeWords(10);
  const a = ids(pickQuizWords({ words, cards: {}, mode: 'write', random: seq(0) }));
  const b = ids(pickQuizWords({ words, cards: {}, mode: 'write', random: seq(0.99) }));
  assert.notDeepEqual(a, b);
});

test('QZ4: en el dictado solo salen palabras con frase de ejemplo', () => {
  const words = [word(1), word(2, { exampleTerm: '' }), word(3, { exampleTerm: '   ' }), word(4)];
  const picked = pickQuizWords({ words, cards: cardFor('w2', 'fr-es'), mode: 'dictation', random: seq(0.6) });
  assert.deepEqual(new Set(ids(picked)), new Set(['w1', 'w4']));
});

test('QZ5: 4 opciones, una correcta, sin textos repetidos, de las palabras del usuario', () => {
  const words = [
    word(1, { meaning: 'el gato' }), word(2, { meaning: 'el gato' }), word(3, { meaning: 'La casa' }), word(4, { meaning: 'la  casa' }),
    word(5, { meaning: 'el perro' }), word(6, { meaning: 'el pan' }), word(7, { meaning: 'el agua' }),
  ];
  for (const target of words) {
    for (const random of [seq(0), seq(0.99), seq(0.31, 0.62, 0.05)]) {
      const options = buildChoiceOptions({ word: target, words, random });
      assert.equal(options.length, 4);
      const correct = options.filter((o) => o.isCorrect);
      assert.deepEqual(correct, [{ wordId: target.id, text: target.meaning, isCorrect: true }]);
      const keys = options.map((o) => normalizeAnswer(o.text));
      assert.equal(new Set(keys).size, 4, `${target.id}: ${keys}`);
      for (const option of options) assert.ok(words.some((w) => w.id === option.wordId && w.meaning === option.text));
    }
  }
});

test('QZ5: el azar cambia el orden de las opciones', () => {
  const words = makeWords(8);
  const a = buildChoiceOptions({ word: words[0], words, random: seq(0) }).map((o) => o.wordId);
  const b = buildChoiceOptions({ word: words[0], words, random: seq(0.99) }).map((o) => o.wordId);
  assert.notDeepEqual(a, b);
});

test('QZ6: sin palabras no hay ningún modo', () => {
  const status = modeStatus({ words: [], hasVoice: true });
  for (const mode of MODES) {
    assert.deepEqual(status[mode], { available: false, reason: 'Añade palabras en Palabras para empezar.' });
  }
});

test('QZ6: la opción múltiple pide 4 traducciones distintas', () => {
  const reason = 'Necesitas al menos 4 palabras con traducciones distintas.';
  assert.deepEqual(modeStatus({ words: makeWords(3), hasVoice: true }).choice, { available: false, reason });
  const repeated = [word(1, { meaning: 'el gato' }), word(2, { meaning: 'El  gato' }), word(3), word(4)];
  assert.deepEqual(modeStatus({ words: repeated, hasVoice: true }).choice, { available: false, reason });
  assert.deepEqual(modeStatus({ words: makeWords(4), hasVoice: true }).choice, { available: true, reason: null });
  assert.deepEqual(modeStatus({ words: makeWords(1), hasVoice: true }).write, { available: true, reason: null });
});

test('QZ6: el dictado pide frases de ejemplo y voz francesa', () => {
  const noExamples = [word(1, { exampleTerm: '' }), word(2, { exampleTerm: ' ' })];
  assert.deepEqual(modeStatus({ words: noExamples, hasVoice: true }).dictation,
    { available: false, reason: 'Ninguna de tus palabras tiene frase de ejemplo. Añádelas en Palabras.' });
  assert.deepEqual(modeStatus({ words: makeWords(2), hasVoice: false }).dictation,
    { available: false, reason: 'Este dispositivo no tiene voz francesa.' });
  assert.deepEqual(modeStatus({ words: makeWords(2), hasVoice: null }).dictation,
    { available: false, reason: 'Comprobando la voz…' });
  assert.deepEqual(modeStatus({ words: makeWords(2), hasVoice: true }).dictation, { available: true, reason: null });
  assert.deepEqual(MODE_MESSAGES, {
    noWords: 'Añade palabras en Palabras para empezar.',
    choice: 'Necesitas al menos 4 palabras con traducciones distintas.',
    noExamples: 'Ninguna de tus palabras tiene frase de ejemplo. Añádelas en Palabras.',
    noVoice: 'Este dispositivo no tiene voz francesa.',
    checkingVoice: 'Comprobando la voz…',
  });
});

test('QZ7: el resumen cuenta aciertos (también solo-acento tolerado) y lista las falladas en orden', () => {
  const results = [
    { word: word(1), mode: 'write', correct: true, accentOnly: false, typed: 'le mot 1' },
    { word: word(2), mode: 'write', correct: false, accentOnly: false, typed: 'x' },
    { word: word(3), mode: 'write', correct: true, accentOnly: true, typed: 'le mot 3' },
    { word: word(4), mode: 'write', correct: false, accentOnly: true, typed: 'y' },
    { word: word(5), mode: 'write', correct: false, accentOnly: false, typed: null },
  ];
  const summary = summarizeQuiz(results);
  assert.equal(summary.total, 5);
  assert.equal(summary.correct, 2);
  assert.deepEqual(summary.failed, [results[1], results[3], results[4]]);
  assert.deepEqual(summarizeQuiz([]), { total: 0, correct: 0, failed: [] });
});

test('expectedAnswer según el modo', () => {
  const w = word(1, { term: "l'eau", meaning: 'el agua', exampleTerm: "Je bois de l'eau." });
  assert.equal(expectedAnswer(w, 'write'), "l'eau");
  assert.equal(expectedAnswer(w, 'dictation'), "Je bois de l'eau.");
  assert.equal(expectedAnswer(w, 'choice'), 'el agua');
});

test('el mensaje sin voz usa el adjetivo del idioma', () => {
  const words = [{ term: 'gatto', meaning: 'gato', exampleTerm: 'Il gatto.' }];
  assert.equal(modeStatus({ words, hasVoice: false, voiceAdjective: 'italiana' }).dictation.reason,
    'Este dispositivo no tiene voz italiana.');
  assert.equal(modeStatus({ words, hasVoice: false }).dictation.reason, 'Este dispositivo no tiene voz francesa.');
});

test('modeStatus con modes y languageName bloquea los modos que faltan', () => {
  const status = modeStatus({ words: makeWords(6), hasVoice: true, modes: ['choice'], languageName: 'Chino' });
  assert.deepEqual(status.choice, { available: true, reason: null });
  assert.deepEqual(status.write, { available: false, reason: 'Llega pronto en chino.' });
  assert.deepEqual(status.dictation, { available: false, reason: 'Llega pronto en chino.' });
});

test('modeStatus sin modes se comporta como hoy', () => {
  const status = modeStatus({ words: makeWords(6), hasVoice: true });
  assert.deepEqual(status.write, { available: true, reason: null });
  assert.deepEqual(status.dictation, { available: true, reason: null });
});

const zhWords = [
  { id: 'a', term: '行', meaning: 'caminar', fields: { pinyin: 'xíng' } },
  { id: 'b', term: '行', meaning: 'fila', fields: { pinyin: 'háng' } },
  { id: 'c', term: '好', meaning: 'bueno', fields: { pinyin: 'hǎo' } },
  { id: 'd', term: '你', meaning: 'tú', fields: { pinyin: 'nǐ' } },
];

test('modeStatus: el dictado sin ejemplo depende de needsExample', () => {
  const words = zhWords;
  assert.deepEqual(modeStatus({ words, hasVoice: true, needsExample: false }).dictation, { available: true, reason: null });
  assert.equal(modeStatus({ words, hasVoice: true }).dictation.reason, MODE_MESSAGES.noExamples);
});

test('pickQuizWords: el dictado sin needsExample incluye palabras sin ejemplo', () => {
  const args = { words: zhWords, cards: {}, mode: 'dictation', random: seq(0.5) };
  assert.equal(pickQuizWords({ ...args, needsExample: false }).length, 4);
  assert.equal(pickQuizWords(args).length, 0);
});

test('pickDirection elige con el azar', () => {
  assert.equal(pickDirection(['to-es'], () => 0.9), 'to-es');
  assert.equal(pickDirection(undefined, () => 0.9), 'to-es');
  const random = seq(0.1, 0.9);
  assert.equal(pickDirection(['to-es', 'from-es'], random), 'to-es');
  assert.equal(pickDirection(['to-es', 'from-es'], random), 'from-es');
});

test('pickDirection con una sola dirección no gasta azar', () => {
  const boom = () => { throw new Error('no debe llamar a random'); };
  assert.equal(pickDirection(['to-es'], boom), 'to-es');
});

test('buildChoiceOptions al revés da caracteres sin repetir', () => {
  const options = buildChoiceOptions({ word: zhWords[0], words: zhWords, random: seq(0.3), direction: 'from-es' });
  assert.equal(options.length, 3);
  assert.equal(new Set(options.map((o) => o.text)).size, options.length);
  assert.ok(options.every((o) => ['行', '好', '你'].includes(o.text)));
  assert.equal(options.filter((o) => o.isCorrect).length, 1);
  assert.equal(options.find((o) => o.isCorrect).wordId, 'a');
});

test('buildChoiceOptions con to-es es igual que hoy', () => {
  const words = makeWords(6);
  const base = buildChoiceOptions({ word: words[0], words, random: seq(0.3) });
  assert.deepEqual(buildChoiceOptions({ word: words[0], words, random: seq(0.3), direction: 'to-es' }), base);
  assert.equal(base.length, 4);
});

test('expectedAnswer con idioma y dirección', () => {
  const w = { ...zhWords[0], exampleTerm: '' };
  assert.equal(expectedAnswer(w, 'choice', { direction: 'from-es' }), '行');
  assert.equal(expectedAnswer(w, 'choice', { direction: 'to-es' }), 'caminar');
  assert.equal(expectedAnswer(w, 'write', { language: chinese }), 'xíng');
  assert.equal(expectedAnswer(w, 'dictation', { language: chinese }), 'xíng');
  assert.equal(expectedAnswer(w, 'write'), '行');
  const f = word(1);
  assert.equal(expectedAnswer(f, 'dictation'), f.exampleTerm);
  assert.equal(expectedAnswer(f, 'write', { language: french }), f.term);
});

test('dictationText según el idioma', () => {
  assert.equal(dictationText(zhWords[0], chinese), '行');
  const f = word(1);
  assert.equal(dictationText(f, french), f.exampleTerm);
  assert.equal(dictationText(f), f.exampleTerm);
});
