import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chinese, toToneMarks, stripTones } from '../js/lang/zh.js';
import { french } from '../js/lang/fr.js';
import { validateWord, filterWords, sortWords } from '../js/lib/words.js';
import { checkAnswer } from '../js/lib/answer-check.js';

const word = (term, pinyin, extra = {}) => ({
  lang: 'zh', term, meaning: 'x', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false,
  fields: { pinyin, examplePinyin: null }, ...extra,
});
const check = (input, existingWords = []) => validateWord(input, { language: chinese, existingWords });

test('metadatos y contrato del chino', () => {
  assert.equal(chinese.code, 'zh');
  assert.equal(chinese.name, 'Chino');
  assert.equal(chinese.htmlLang, 'zh-Hans');
  assert.equal(chinese.voiceLang, 'zh-CN');
  assert.equal(chinese.adjectiveFem, 'china');
  assert.deepEqual(chinese.deck, { url: 'data/zh-deck.json', name: '20 palabras HSK 1' });
  assert.deepEqual(chinese.fieldKeys, ['pinyin', 'examplePinyin']);
  const collator = chinese.collator.resolvedOptions();
  assert.equal(collator.locale.split('-')[0], 'es');
  assert.equal(collator.sensitivity, 'base');
  assert.equal(collator.numeric, true);
  assert.deepEqual(chinese.reading, { term: 'pinyin', example: 'examplePinyin' });
  assert.equal(chinese.termLabel, 'Caracteres');
  assert.equal(chinese.searchLabel, 'Buscar por caracteres, pinyin o español');
  // El chino ya no limita los modos del Quiz
  assert.equal(chinese.quizModes, undefined);
  assert.deepEqual(chinese.voiceAvoid, ['zh-HK', 'zh-MO', 'yue']);
  assert.deepEqual(chinese.voiceAlternates, ['cmn-CN', 'cmn-Hans-CN']);
  assert.deepEqual(chinese.formFields, [
    { key: 'pinyin', label: 'Pinyin', kind: 'text', hint: 'Puedes escribir números: ni3 hao3.' },
    { key: 'examplePinyin', label: 'Pinyin del ejemplo', kind: 'text', placement: 'example' },
  ]);
  assert.deepEqual(chinese.formHints, { accent: 'el tono' });
  assert.equal(chinese.exactLabel, 'Exigir tonos');
  assert.equal(chinese.exactHelp, 'Si no los exiges, «ni hao» por «nǐ hǎo» cuenta como acierto, con un aviso.');
  // El chino compara pinyin con su propia función
  assert.notEqual(chinese.checkAnswer, checkAnswer);
  for (const hook of ['normalizeTerm', 'normalizeExample', 'cleanFields', 'validateFields', 'lemmaOf', 'duplicateKey', 'sortKey', 'searchTexts',
    'checkAnswer', 'quizExpected', 'dictationText', 'normalizeQuery']) {
    assert.equal(typeof chinese[hook], 'function', hook);
  }
});

test('csv del chino', () => {
  assert.equal(chinese.csv.term, 'chino');
  assert.equal(chinese.csv.meaning, 'espanol');
  assert.equal(chinese.csv.exampleTerm, 'ejemplo_chino');
  assert.equal(chinese.csv.exampleMeaning, 'ejemplo_espanol');
  assert.deepEqual(chinese.csv.fields.map((f) => [f.column, f.key]), [['pinyin', 'pinyin'], ['ejemplo_pinyin', 'examplePinyin']]);
  const [pinyin, examplePinyin] = chinese.csv.fields;
  assert.equal(pinyin.parse('  ni3   hao3 ').value, 'ni3 hao3');
  assert.equal(pinyin.parse('').value, null);
  assert.equal(examplePinyin.parse(' Wo3 hen3 hao3. ').value, 'Wo3 hen3 hao3.');
  assert.equal(examplePinyin.parse('  ').value, null);
  assert.equal(pinyin.format(null), '');
  assert.equal(pinyin.format('nǐ hǎo'), 'nǐ hǎo');
});

test('toToneMarks convierte los números a marcas', () => {
  const cases = [
    ['ni3 hao3', 'nǐ hǎo'],
    ['xie4xie5', 'xièxie'],
    ['lv4', 'lǜ'],
    ['lu:4', 'lǜ'],
    ['lü4', 'lǜ'],
    ['nü3', 'nǚ'],
    ['ma5', 'ma'],
    ['ma', 'ma'],
    ['zhong1guo2', 'zhōngguó'],
    ['gou3', 'gǒu'],
    ['liu2', 'liú'],
    ['gui4', 'guì'],
    ['Ni3 hao3!', 'Nǐ hǎo!'],
    ['nǐ hǎo', 'nǐ hǎo'],
    ['ni6', 'ni6'],
  ];
  for (const [input, expected] of cases) assert.equal(toToneMarks(input), expected, input);
  // El resultado está en NFC, también si la ü llega descompuesta
  assert.equal(toToneMarks('lu' + String.fromCharCode(0x308) + '4'), 'lǜ');
  assert.equal(toToneMarks('ma1'), 'm' + String.fromCharCode(0x101));
  assert.equal(toToneMarks(''), '');
});

test('toToneMarks: la ü tras j, q, x, y se escribe u', () => {
  const cases = [
    ['qv4', 'qù'],
    ['jv1', 'jū'],
    ['xv2', 'xú'],
    ['yv3', 'yǔ'],
    ['qu:4', 'qù'],
    ['qü4', 'qù'],
    ['Qv4', 'Qù'],
    ['xue2', 'xué'],
    ['lv4', 'lǜ'],
    ['nv3', 'nǚ'],
    // Sílabas pegadas: la regla mira la letra justo antes de la ü
    ['qulv3', 'qulǚ'],
    ['xinv3', 'xinǚ'],
    ['nüxv3', 'nüxǔ'],
  ];
  for (const [input, expected] of cases) assert.equal(toToneMarks(input), expected, input);
});

test('stripTones quita las marcas de tono y conserva la ü', () => {
  assert.equal(stripTones('nǐ hǎo'), 'ni hao');
  assert.equal(stripTones('lǜ'), 'lü');
  assert.equal(stripTones(''), '');
});

test('validateWord: palabras válidas', () => {
  const plain = check(word('你好', 'nǐ hǎo'));
  assert.deepEqual(plain.errors, {});
  assert.equal(plain.word.fields.pinyin, 'nǐ hǎo');
  const numbers = check(word('你好', 'ni3 hao3'));
  assert.deepEqual(numbers.errors, {});
  assert.equal(numbers.word.fields.pinyin, 'nǐ hǎo');
  const thanks = check(word('谢谢', 'xie4xie5'));
  assert.deepEqual(thanks.errors, {});
  assert.equal(thanks.word.fields.pinyin, 'xièxie');
  assert.equal(check(word('去', 'qv4')).word.fields.pinyin, 'qù');
  const example = check(word('好', 'hao3', {
    exampleTerm: '我很好。', exampleMeaning: 'Estoy bien.', fields: { pinyin: 'hao3', examplePinyin: 'Wo3 hen3 hao3.' },
  }));
  assert.deepEqual(example.errors, {});
  assert.equal(example.word.fields.examplePinyin, 'Wǒ hěn hǎo.');
  assert.equal(example.word.exampleTerm, '我很好。');
});

test('validateWord: errores exactos', () => {
  assert.equal(check(word('hello', 'ni3')).errors.term, 'Escribe la palabra en caracteres chinos.');
  assert.equal(check(word('你好', null)).errors.pinyin, 'Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.');
  assert.equal(check(word('你好', '   ')).errors.pinyin, 'Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.');
  const invalid = 'El pinyin solo lleva letras, tonos (ā á ǎ à o 1 a 5) y espacios.';
  assert.equal(check(word('你好', 'ni hao 你')).errors.pinyin, invalid);
  assert.equal(check(word('你', 'ni6')).errors.pinyin, invalid);
  assert.equal(check(word('你好', 'a'.repeat(201))).errors.pinyin, 'Máximo 200 caracteres.');
  assert.equal(check(word('你好', 'a'.repeat(200))).errors.pinyin, undefined);
  const noExamplePinyin = check(word('好', 'hao3', { exampleTerm: '我很好。', exampleMeaning: 'Estoy bien.' }));
  assert.equal(noExamplePinyin.errors.examplePinyin, 'Escribe el pinyin del ejemplo.');
  const noExample = check(word('好', 'hao3', { fields: { pinyin: 'hao3', examplePinyin: 'Wo3 hen3 hao3.' } }));
  assert.equal(noExample.errors.exampleTerm, 'Falta el ejemplo en chino.');
  // Con la traducción del ejemplo pero sin ejemplo, el mensaje es el mismo
  const both = check(word('好', 'hao3', { exampleMeaning: 'Estoy bien.', fields: { pinyin: 'hao3', examplePinyin: 'Wo3 hen3 hao3.' } }));
  assert.equal(both.errors.exampleTerm, 'Falta el ejemplo en chino.');
  // El pinyin del ejemplo admite la puntuación común, pero no caracteres chinos
  assert.equal(check(word('好', 'hao3', {
    exampleTerm: '你好吗？', exampleMeaning: '¿Cómo estás?', fields: { pinyin: 'hao3', examplePinyin: 'Ni3 hao3 ma5?' },
  })).ok, true);
  assert.equal(check(word('好', 'hao3', {
    exampleTerm: '我很好。', exampleMeaning: 'Estoy bien.', fields: { pinyin: 'hao3', examplePinyin: '我 hen3' },
  })).errors.examplePinyin, invalid);
});

test('validateWord: limpieza de caracteres y pinyin', () => {
  assert.equal(check(word('你 好', 'ni3 hao3')).word.term, '你好');
  const example = check(word('好', 'hao3', {
    exampleTerm: '我 很 好 。', exampleMeaning: 'Estoy bien.', fields: { pinyin: 'hao3', examplePinyin: 'Wo3  hen3 hao3.' },
  }));
  assert.equal(example.word.exampleTerm, '我很好。');
  assert.equal(example.word.fields.examplePinyin, 'Wǒ hěn hǎo.');
  assert.equal(check(word('你好', 'Nǐ Hǎo')).word.fields.pinyin, 'nǐ hǎo');
  const nfd = 'n' + 'i' + String.fromCharCode(0x30c) + ' ha' + String.fromCharCode(0x30c) + 'o';
  assert.equal(check(word('你好', nfd)).word.fields.pinyin, 'nǐ hǎo');
});

test('duplicadas: caracteres y pinyin con tonos', () => {
  const existing = [{ ...check(word('行', 'xíng')).word, id: 'w1' }];
  assert.equal(check(word('行', 'háng'), existing).ok, true);
  const twice = [{ ...check(word('你好', 'nǐ hǎo')).word, id: 'w2' }];
  assert.equal(check(word('你好', 'ni3 hao3'), twice).errors.term, '«你好» ya está en tu lista.');
  const inFrench = [{ ...twice[0], lang: 'fr' }];
  assert.equal(check(word('你好', 'nǐ hǎo'), inFrench).ok, true);
  // Una palabra francesa no choca con una china igual
  const frenchWord = { lang: 'fr', term: '你好', meaning: 'x', fields: { gender: null } };
  assert.equal(validateWord(frenchWord, { language: french, existingWords: twice }).errors.term, undefined);
});

test('lemmaOf son los caracteres', () => {
  assert.equal(chinese.lemmaOf('你好', { pinyin: 'nǐ hǎo', examplePinyin: null }), '你好');
  assert.equal(check(word('你好', 'nǐ hǎo')).word.lemma, '你好');
});

test('búsqueda por pinyin con o sin tonos y espacios, caracteres y español', () => {
  const words = [check({ ...word('你好', 'nǐ hǎo'), meaning: 'hola' }).word, check({ ...word('谢谢', 'xièxie'), meaning: 'gracias' }).word];
  for (const query of ['nihao', 'ni hao', 'nǐ hǎo', '你好', 'hola']) {
    assert.deepEqual(filterWords(words, { query }, chinese).map((w) => w.term), ['你好'], query);
  }
  assert.deepEqual(chinese.searchTexts({ term: "西安", fields: { pinyin: "xī'ān", examplePinyin: null } }), ["xī'ān", 'xīān']);
  assert.deepEqual(chinese.searchTexts({ term: '你好', fields: {} }), []);
});

test('orden por pinyin sin tonos y luego por tono', () => {
  const list = [['吗', 'ma'], ['骂', 'mà'], ['马', 'mǎ'], ['麻', 'má'], ['妈', 'mā']].map(([t, p]) => check(word(t, p)).word);
  assert.deepEqual(sortWords(list, chinese).map((w) => w.term), ['妈', '麻', '马', '骂', '吗']);
  const pair = [check(word('你好', 'nǐ hǎo')).word, check(word('爱', 'ài')).word];
  assert.deepEqual(sortWords(pair, chinese).map((w) => w.term), ['爱', '你好']);
  assert.equal(chinese.sortKey('你好', { pinyin: 'nǐ hǎo' }), 'nihao 33');
  assert.equal(chinese.sortKey('谢谢', { pinyin: 'xièxie' }), 'xiexie 45');
});

test('checkAnswer del chino compara el pinyin', () => {
  const T = { requireAccents: false };
  const E = { requireAccents: true };
  const ok = { correct: true, accentOnly: false };
  const wrong = { correct: false, accentOnly: false };
  const tone = { correct: true, accentOnly: true, formHint: 'accent' };
  const cases = [
    ['nǐ hǎo', 'nǐ hǎo', E, ok],
    ['ni3 hao3', 'nǐ hǎo', E, ok],
    ['Ni3Hao3', 'nǐ hǎo', E, ok],
    ['nǐhǎo', 'nǐ hǎo', E, ok],
    ['ni hao', 'nǐ hǎo', T, tone],
    ['ni hao', 'nǐ hǎo', E, { correct: false, accentOnly: true, formHint: 'accent' }],
    ['ni2 hao3', 'nǐ hǎo', T, tone],
    ['ni3 hao', 'nǐ hǎo', T, tone],
    ['wo3 hao3', 'nǐ hǎo', T, wrong],
    ['', 'nǐ hǎo', T, wrong],
    ['   ', 'nǐ hǎo', T, wrong],
    ['lv4', 'lǜ', E, ok],
    ['lu:4', 'lǜ', E, ok],
    ['lu4', 'lǜ', T, wrong],
    ['qu4', 'qù', E, ok],
    ['qü4', 'qù', E, ok],
    ["xi'an1", "xī'ān", T, tone],
    ['ni3 hao3!', 'nǐ hǎo', E, ok],
    ['xī-ān', "xī'ān", E, ok],
    ['qulv3you2', 'qù lǚyóu', T, tone],
    ['ni3 hao3。', 'nǐ hǎo', E, ok],
    ['ni3，hao3？！：；、', 'nǐ hǎo', E, ok],
    ['xi1' + String.fromCharCode(0x2011) + 'an1', "xī'ān", E, ok],
  ];
  for (const [typed, expected, options, result] of cases) {
    assert.deepEqual(chinese.checkAnswer(typed, expected, options), result, `${typed} / ${expected}`);
  }
  // Una ü descompuesta (NFD) cuenta igual
  assert.deepEqual(chinese.checkAnswer('lu' + String.fromCharCode(0x308, 0x300), 'lǜ', E), ok);
});

test('búsqueda con números de tono', () => {
  const words = [check({ ...word('你好', 'nǐ hǎo'), meaning: 'hola' }).word, check({ ...word('谢谢', 'xièxie'), meaning: 'gracias' }).word];
  for (const query of ['hao3', 'ni3', 'ni3 hao3', 'Ni3Hao3']) {
    assert.deepEqual(filterWords(words, { query }, chinese).map((w) => w.term), ['你好'], query);
  }
  assert.equal(chinese.normalizeQuery('ni3 hao3'), 'nǐ hǎo');
  assert.equal(chinese.normalizeQuery(''), '');
});

test('ganchos del Quiz en chino', () => {
  const w = check({ ...word('你好', 'ni3 hao3'), meaning: 'hola' }).word;
  assert.equal(chinese.quizExpected(w, 'write'), 'nǐ hǎo');
  assert.equal(chinese.quizExpected(w, 'dictation'), 'nǐ hǎo');
  assert.equal(chinese.dictationText(w), w.term);
  assert.equal(chinese.dictationNeedsExample, false);
  assert.deepEqual(chinese.choiceDirections, ['to-es', 'from-es']);
  assert.deepEqual(chinese.quizTexts, {
    choiceMode: 'Ves caracteres o un significado y eliges la respuesta.',
    writeName: 'Escribir el pinyin',
    writeMode: 'Ves el significado y escribes el pinyin con tonos.',
    dictationMode: 'Oyes una palabra en chino y escribes su pinyin.',
    answerLabel: 'Escribe el pinyin (puedes usar números: ni3 hao3)',
  });
});
