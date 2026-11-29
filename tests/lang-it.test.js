import { test } from 'node:test';
import assert from 'node:assert/strict';
import { italian, normalizeItalianWord } from '../js/lang/it.js';

const NO_ACCENTS = { requireAccents: false };
const ACCENTS = { requireAccents: true };

test('metadatos del italiano', () => {
  assert.equal(italian.code, 'it');
  assert.equal(italian.name, 'Italiano');
  assert.equal(italian.htmlLang, 'it');
  assert.equal(italian.voiceLang, 'it-IT');
  assert.equal(italian.adjectiveFem, 'italiana');
  assert.deepEqual(italian.deck, { url: 'data/it-deck.json', name: '20 palabras A1' });
  assert.deepEqual(italian.fieldKeys, ['gender']);
});

test('normalizeItalianWord deja el apóstrofo recto y sin espacios', () => {
  assert.equal(normalizeItalianWord('l’ amico'), "l'amico");
  assert.equal(normalizeItalianWord('l‘ amico'), "l'amico");
  assert.equal(normalizeItalianWord('lʼ amico'), "l'amico");
});

test('con género, la palabra necesita artículo', () => {
  assert.equal(
    italian.validateFields('amico', { gender: 'm' }).term,
    "Con género, escribe el artículo: il, lo, l', i, gli, le, un, uno, una o un'.",
  );
});

test('el artículo debe coincidir con el género', () => {
  assert.equal(
    italian.validateFields('la libro', { gender: 'm' }).gender,
    '«la» es femenino: cambia el género o el artículo.',
  );
  assert.equal(
    italian.validateFields('il casa', { gender: 'f' }).gender,
    '«il» es masculino: cambia el género o el artículo.',
  );
});

test('combinaciones válidas no dan error', () => {
  const ok = [['lo zaino', 'm'], ['gli amici', 'm'], ["un'amica", 'f'], ["l'acqua", 'f'], ["l'amico", 'm'],
    ['uno studente', 'm'], ['le amiche', 'f'], ['una casa', 'f'], ['il libro', 'm'], ['i libri', 'm'], ['la casa', 'f'], ['un amico', 'm'], ['L’acqua', 'f']];
  for (const [term, gender] of ok) assert.deepEqual(italian.validateFields(term, { gender }), {}, term);
});

test('sin género no se exige artículo; género inválido da error', () => {
  assert.deepEqual(italian.validateFields('bello', { gender: null }), {});
  assert.deepEqual(italian.validateFields('', { gender: 'm' }), {});
  assert.ok(italian.validateFields('il libro', { gender: 'x' }).gender);
});

test('cleanFields y columnas del CSV', () => {
  assert.deepEqual(italian.cleanFields({}), { gender: null });
  assert.deepEqual(italian.cleanFields({ gender: '' }), { gender: null });
  assert.deepEqual(italian.cleanFields({ gender: 'f' }), { gender: 'f' });
  assert.equal(italian.csv.term, 'italiano');
  assert.equal(italian.csv.meaning, 'espanol');
  assert.equal(italian.csv.exampleTerm, 'ejemplo_italiano');
  assert.equal(italian.csv.exampleMeaning, 'ejemplo_espanol');
  const [field] = italian.csv.fields;
  assert.equal(field.column, 'genero');
  assert.equal(field.key, 'gender');
  assert.deepEqual(field.parse('Masculino'), { value: 'm' });
  assert.deepEqual(field.parse(' F '), { value: 'f' });
  assert.deepEqual(field.parse(''), { value: null });
  assert.ok(field.parse('z').problem);
  assert.equal(field.format('m'), 'm');
  assert.equal(field.format(null), '');
});

test('formFields describe el campo de género', () => {
  assert.deepEqual(italian.formFields, [{
    key: 'gender', label: 'Género', kind: 'choice',
    options: [{ value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: '', label: 'Sin género' }],
  }]);
});

test('lemmaOf quita el artículo solo con género', () => {
  assert.equal(italian.lemmaOf('L’acqua', { gender: 'f' }), 'acqua');
  assert.equal(italian.lemmaOf('Gli amici', { gender: 'm' }), 'amici');
  assert.equal(italian.lemmaOf("un'amica", { gender: 'f' }), 'amica');
  assert.equal(italian.lemmaOf("un po'", { gender: null }), "un po'");
});

test('duplicateKey normaliza y pasa a minúsculas', () => {
  assert.equal(italian.duplicateKey('  L’ Amico '), "l'amico");
});

test('sortKey quita el artículo inicial', () => {
  assert.equal(italian.sortKey('lo zaino'), 'zaino');
  assert.equal(italian.sortKey("l'acqua"), 'acqua');
  assert.equal(italian.sortKey("un'amica"), 'amica');
  assert.equal(italian.sortKey('casa'), 'casa');
});

test('checkAnswer: apóstrofo en lugar de acento, sin exigir acentos', () => {
  assert.deepEqual(italian.checkAnswer("e'", 'è', NO_ACCENTS), { correct: true, accentOnly: true });
  assert.equal(italian.checkAnswer("perche'", 'perché', NO_ACCENTS).accentOnly, true);
  assert.equal(italian.checkAnswer("perche'", 'perché', NO_ACCENTS).correct, true);
  assert.deepEqual(italian.checkAnswer("citta'", 'città', NO_ACCENTS), { correct: true, accentOnly: true });
  assert.deepEqual(italian.checkAnswer("piu'", 'più', NO_ACCENTS), { correct: true, accentOnly: true });
});

test("checkAnswer: «po'» conserva su apóstrofo", () => {
  assert.deepEqual(italian.checkAnswer("un po'", "un po'", NO_ACCENTS), { correct: true, accentOnly: false });
  assert.deepEqual(italian.checkAnswer('un pò', "un po'", NO_ACCENTS), { correct: true, accentOnly: true });
  assert.deepEqual(italian.checkAnswer("un po' di", "un po' di", NO_ACCENTS), { correct: true, accentOnly: false });
});

test('checkAnswer: acento normal sin aviso', () => {
  assert.deepEqual(italian.checkAnswer('Città', 'città', NO_ACCENTS), { correct: true, accentOnly: false });
});

test('checkAnswer exigiendo acentos', () => {
  assert.deepEqual(italian.checkAnswer("e'", 'è', ACCENTS), { correct: false, accentOnly: true });
  assert.deepEqual(italian.checkAnswer('è', 'è', ACCENTS), { correct: true, accentOnly: false });
});

test('checkAnswer: vacío y errores reales', () => {
  assert.deepEqual(italian.checkAnswer('', 'è', NO_ACCENTS), { correct: false, accentOnly: false });
  assert.deepEqual(italian.checkAnswer("l'amico", "l'amica", NO_ACCENTS), { correct: false, accentOnly: false });
  assert.deepEqual(italian.checkAnswer("l' amico", "l'amico", NO_ACCENTS), { correct: true, accentOnly: false });
});
