// Textos y campos de Palabras, Estudiar y Quiz según el idioma activo (Etapa 18, entrega 2)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { french } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';
import { german } from '../js/lang/de.js';
import { fake } from './helpers/fake-language.js';
import { vocabTexts, vocabStartText, choiceInputs, hasGenderField, importLangNote, genderFilterOptions, genderFilterValue, genderName, extraLines, wordMeta, readingOf, fieldPlacement } from '../js/screens/vocabulary.js';
import { directionLabels, studyTexts } from '../js/screens/study.js';
import { chinese } from '../js/lang/zh.js';
import { validateWord } from '../js/lib/words.js';
import { quizTexts, feedbackTitle, quizReading, failedSummary, questionReading, exampleReading } from '../js/screens/quiz.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// --- Palabras ---
test('con francés, los textos de Palabras son idénticos a los de hoy', () => {
  assert.deepEqual(vocabTexts(french), {
    term: 'Francés (con artículo si es sustantivo)',
    example: 'Ejemplo en francés (opcional)',
    search: 'Buscar en francés o español',
    deck: 'Añadir 100 palabras A1',
  });
  // Y son los mismos que ya trae index.html
  for (const text of Object.values(vocabTexts(french))) assert.ok(html.includes(`>${text}<`), text);
});

test('con italiano, las etiquetas dicen el idioma y el botón del mazo muestra 20 palabras', () => {
  assert.deepEqual(vocabTexts(italian), {
    term: 'Italiano (con artículo si es sustantivo)',
    example: 'Ejemplo en italiano (opcional)',
    search: 'Buscar en italiano o español',
    deck: 'Añadir 20 palabras A1',
  });
});

test('texto de inicio de Palabras: francés igual que hoy, italiano con su número, sin mazo no promete mazo', () => {
  const frText = vocabStartText(french);
  assert.equal(frText, 'Empieza con 100 palabras frecuentes de nivel A1 o añade las tuyas.');
  assert.ok(html.includes(`>${frText}<`));
  assert.equal(vocabStartText(italian), 'Empieza con 20 palabras frecuentes de nivel A1 o añade las tuyas.');
  assert.equal(vocabStartText({ deck: null }), 'Añade las tuyas para empezar.');
});

test('choiceInputs da los mismos ids y valores que el grupo de género de hoy', () => {
  assert.deepEqual(choiceInputs(french.formFields[0]), [
    { id: 'form-gender-m', name: 'gender', value: 'm', label: 'Masculino' },
    { id: 'form-gender-f', name: 'gender', value: 'f', label: 'Femenino' },
    { id: 'form-gender-none', name: 'gender', value: '', label: 'Sin género' },
  ]);
  assert.deepEqual(choiceInputs(italian.formFields[0]), choiceInputs(french.formFields[0]));
});

test('choiceInputs sirve para otro campo (p. ej. «Neutro» del alemán)', () => {
  const field = { key: 'plural', label: 'Plural', kind: 'choice', options: [{ value: 'die', label: 'die' }, { value: '', label: 'Ninguno' }] };
  assert.deepEqual(choiceInputs(field), [
    { id: 'form-plural-die', name: 'plural', value: 'die', label: 'die' },
    { id: 'form-plural-none', name: 'plural', value: '', label: 'Ninguno' },
  ]);
});

test('el filtro de género solo aparece si el idioma tiene el campo gender', () => {
  assert.equal(hasGenderField(french), true);
  assert.equal(hasGenderField(italian), true);
  assert.equal(hasGenderField(fake), false);
});

test('el aviso del idioma al importar sale con más de un idioma en uso o si el archivo va a otro idioma (R9)', () => {
  const note = (inUse, fileLang, activeLang, n = 3, target = 'Francés') => importLangNote({ inUse, fileLang, activeLang, n, target });
  // (a) archivo fr, activo fr, solo fr en uso → oculto (quien usa solo francés no ve nada nuevo)
  assert.equal(note(['fr'], 'fr', 'fr'), null);
  // (b) archivo fr, activo it, solo it en uso → se ve
  assert.equal(note(['it'], 'fr', 'it'), 'Se añadirán 3 palabras a Francés.');
  // (c) archivo it, activo it, fr e it en uso → se ve
  assert.equal(note(['fr', 'it'], 'it', 'it', 2, 'Italiano'), 'Se añadirán 2 palabras a Italiano.');
  // (d) aún sin cargar (null), archivo fr, activo fr → oculto
  assert.equal(note(null, 'fr', 'fr'), null);
  // (e) aún sin cargar (null), archivo fr, activo it → se ve
  assert.equal(note(null, 'fr', 'it'), 'Se añadirán 3 palabras a Francés.');
  // Lista vacía y singular/plural
  assert.equal(note([], 'fr', 'fr'), null);
  assert.equal(note(['fr', 'it'], 'fr', 'fr', 1), 'Se añadirá 1 palabra a Francés.');
  assert.equal(note(['it'], 'fr', 'it', 0), 'Se añadirán 0 palabras a Francés.');
});

// --- Estudiar ---
test('con francés, las direcciones son las de hoy', () => {
  assert.deepEqual(directionLabels(french), { 'to-es': 'Francés → español', 'from-es': 'Español → francés' });
});

test('con italiano, las direcciones dicen el idioma', () => {
  assert.deepEqual(directionLabels(italian), { 'to-es': 'Italiano → español', 'from-es': 'Español → italiano' });
});

test('la tarjeta de Estudiar nombra el idioma; con francés, igual que hoy', () => {
  assert.deepEqual(studyTexts(french), {
    front: 'Francés', listen: 'Oír en francés', listenExample: 'Oír la frase de ejemplo en francés',
  });
  assert.ok(html.includes('aria-label="Oír en francés"') && html.includes('aria-label="Oír la frase de ejemplo en francés"'));
  assert.deepEqual(studyTexts(italian), {
    front: 'Italiano', listen: 'Oír en italiano', listenExample: 'Oír la frase de ejemplo en italiano',
  });
});

// --- Quiz ---
test('con francés, los textos del quiz son idénticos a los de hoy', () => {
  const texts = quizTexts(french);
  assert.deepEqual(texts, {
    prompt: { choice: 'Francés', write: 'Español', dictation: 'Dictado' },
    answer: { write: 'Escribe en francés (con artículo)', dictation: 'Escribe lo que oyes' },
    modes: {
      choice: 'Ves una palabra en francés y eliges su traducción.',
      writeName: 'Escribir en francés',
      write: 'Ves la palabra en español y la escribes en francés, con su artículo.',
      dictation: 'Oyes una frase en francés y la escribes.',
    },
    listen: 'Oír en francés',
    listenExample: 'Oír el ejemplo en francés',
    exactLabel: 'Exigir acentos',
    exactHelp: 'Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.',
  });
  for (const text of Object.values(texts.modes)) assert.ok(html.includes(`>${text}<`), text);
  assert.ok(html.includes(`>${texts.answer.write}<`));
});

test('con italiano, el quiz nombra el italiano', () => {
  const texts = quizTexts(italian);
  assert.equal(texts.prompt.choice, 'Italiano');
  assert.equal(texts.answer.write, 'Escribe en italiano (con artículo)');
  assert.equal(texts.modes.writeName, 'Escribir en italiano');
  assert.equal(texts.modes.dictation, 'Oyes una frase en italiano y la escribes.');
  assert.equal(texts.listen, 'Oír en italiano');
});

test('el quiz trae la etiqueta y la ayuda de la casilla por idioma', () => {
  for (const lang of [french, italian]) {
    const texts = quizTexts(lang);
    assert.equal(texts.exactLabel, 'Exigir acentos');
    assert.ok(html.includes(`>${texts.exactLabel}<`));
    assert.ok(html.includes(`>${texts.exactHelp}<`));
  }
  assert.equal(quizTexts(german).exactLabel, german.exactLabel);
  assert.equal(quizTexts(german).exactHelp, german.exactHelp);
});

test('feedbackTitle nombra el aviso según el idioma', () => {
  const fr = french.formHints;
  assert.equal(feedbackTitle({ correct: true, accentOnly: true }, fr), 'Correcto, pero ojo con el acento');
  assert.equal(feedbackTitle({ correct: false, accentOnly: true }, fr), 'Solo te falló el acento');
  assert.equal(feedbackTitle({ correct: true, accentOnly: false }, fr), 'Correcto');
  assert.equal(feedbackTitle({ correct: false, accentOnly: false }, fr), 'Incorrecto');
  const de = german.formHints;
  assert.equal(feedbackTitle({ correct: true, accentOnly: true, formHint: 'case' }, de), 'Correcto, pero ojo con la mayúscula');
  assert.equal(feedbackTitle({ correct: false, accentOnly: true, formHint: 'case' }, de), 'Solo te falló la mayúscula');
  assert.equal(feedbackTitle({ correct: false, accentOnly: true, formHint: 'accent' }, de), 'Solo te falló la diéresis o la ß');
});

// --- Cableado (en el código de las pantallas) ---
const source = (name) => readFileSync(new URL(`../js/screens/${name}.js`, import.meta.url), 'utf8');

test('el quiz revisa con language.checkAnswer y le pasa el adjetivo a modeStatus', () => {
  const quiz = source('quiz');
  assert.match(quiz, /language\.checkAnswer\(typed/);
  assert.doesNotMatch(quiz, /from '\.\.\/lib\/answer-check\.js'/);
  assert.match(quiz, /voiceAdjective: language\.adjectiveFem/);
  assert.match(quiz, /hasVoice\(synth, language\)/);
});

test('Estudiar pasa los valores de los botones de dirección tal cual a saveSettings', () => {
  const study = source('study');
  assert.doesNotMatch(study, /SETTING_OF_RADIO|RADIO_OF_SETTING/);
  assert.match(study, /direction: settingsForm\.elements\.direction\.value/);
});

test('Palabras usa getInUse para el aviso del idioma y no la lista del registro', () => {
  const vocab = source('vocabulary');
  assert.doesNotMatch(vocab, /codes\(\)\.length/);
  assert.match(vocab, /importLangNote\(\{ inUse: getInUse\(\), fileLang: lang, activeLang: language\.code/);
});

test('ninguna pantalla deja lang="fr" fijo en Palabras, Estudiar y Quiz', () => {
  for (const name of ['vocabulary', 'study', 'quiz']) {
    assert.doesNotMatch(source(name), /'lang', 'fr'|lang: 'fr'/, name);
  }
});

test('nadie llama ya a playFrench ni a hasFrenchVoice', () => {
  for (const name of ['vocabulary', 'study', 'quiz', 'chat', 'word-card', 'voice']) {
    assert.doesNotMatch(source(name), /playFrench|hasFrenchVoice/, name);
  }
});

test('sin voz del idioma, el quiz no muestra los botones de escuchar', () => {
  const quiz = source('quiz');
  assert.match(quiz, /promptListen\.hidden = mode !== 'choice' \|\| voiceReady === false;/);
  assert.match(quiz, /\$\('#quiz-feedback-listen'\)\.hidden = mode === 'choice' \|\| voiceReady === false;/);
});

const FILTER_FR = [
  { value: 'all', label: 'Todos' }, { value: 'm', label: 'Masculino' },
  { value: 'f', label: 'Femenino' }, { value: 'none', label: 'Sin género' },
];

test('genderFilterOptions: francés e italiano como index.html; alemán agrega Neutro', () => {
  assert.deepEqual(genderFilterOptions(french), FILTER_FR);
  assert.deepEqual(genderFilterOptions(italian), FILTER_FR);
  assert.deepEqual(genderFilterOptions(german), [
    FILTER_FR[0], FILTER_FR[1], FILTER_FR[2], { value: 'n', label: 'Neutro' }, FILTER_FR[3],
  ]);
  assert.deepEqual(genderFilterOptions({ formFields: [] }), []);
});

test('genderFilterValue: sin campo de género no filtra', () => {
  assert.equal(genderFilterValue({ formFields: [] }, ''), 'all');
  assert.equal(genderFilterValue(german, 'n'), 'n');
});

test('genderName: etiqueta en minúsculas; null es «sin género»; sin campo, null', () => {
  assert.equal(genderName(french, 'm'), 'masculino');
  assert.equal(genderName(french, null), 'sin género');
  assert.equal(genderName(german, 'n'), 'neutro');
  assert.equal(genderName({ formFields: [] }, 'm'), null);
});

test('extraLines: un elemento por campo de texto con valor', () => {
  assert.deepEqual(extraLines(french, { fields: { gender: 'm' } }), []);
  assert.deepEqual(extraLines(german, { fields: { gender: 'n', plural: 'die Häuser' } }), [{ label: 'Plural', value: 'die Häuser' }]);
  assert.deepEqual(extraLines(german, { fields: { gender: 'n', plural: null } }), []);
  assert.deepEqual(extraLines(german, {}), []);
});

test('wordMeta: la ficha francesa sigue diciendo «masculino · Comida»', () => {
  assert.equal(wordMeta(french, { fields: { gender: 'm' }, category: 'Comida' }), 'masculino · Comida');
  assert.equal(wordMeta(french, { fields: { gender: null }, category: '' }), 'sin género');
  assert.equal(wordMeta(german, { fields: { gender: 'n' }, category: 'Casa' }), 'neutro · Casa');
  assert.equal(wordMeta({ formFields: [] }, { category: 'Casa' }), 'Casa');
});

test('vocabStartText toma nivel y número del nombre del mazo', () => {
  assert.equal(vocabStartText({ deck: { name: '100 palabras A1' } }), 'Empieza con 100 palabras frecuentes de nivel A1 o añade las tuyas.');
  assert.equal(vocabStartText({ deck: { name: '20 palabras A1-A2' } }), 'Empieza con 20 palabras frecuentes de nivel A1-A2 o añade las tuyas.');
  assert.equal(vocabStartText(chinese), 'Empieza con 20 palabras frecuentes de nivel HSK 1 o añade las tuyas.');
});

test('quizReading muestra caracteres y pinyin solo si el idioma tiene lectura', () => {
  // Palabra con la forma real guardada (el pinyin va dentro de fields)
  const { word } = validateWord({ lang: 'zh', term: '你好', meaning: 'hola', fields: { pinyin: 'nǐ hǎo' } }, { language: chinese });
  assert.equal(quizReading(chinese, word), '你好 · nǐ hǎo');
  assert.equal(quizReading(french, { term: 'le chat' }), null);
  assert.equal(quizReading(chinese, { term: '你好' }), null);
});

test('el quiz pasa needsExample y languageName a modeStatus y a pickQuizWords', () => {
  const quiz = source('quiz');
  // quizModes ya no existe en ningún idioma: el dictado del chino no necesita ejemplo
  assert.doesNotMatch(quiz, /quizModes/);
  assert.equal((quiz.match(/needsExample: language\.dictationNeedsExample \?\? true/g) ?? []).length, 2);
  assert.match(quiz, /languageName: language\.name/);
  assert.match(html, /id="quiz-reading"/);
});

// --- Chino: el Quiz ---
test('quizTexts del chino: los modos y la etiqueta del campo salen del idioma', () => {
  const t = chinese.quizTexts;
  assert.deepEqual(quizTexts(chinese), {
    prompt: { choice: 'Chino', write: 'Español', dictation: 'Dictado' },
    answer: { write: t.answerLabel, dictation: t.answerLabel },
    modes: { choice: t.choiceMode, writeName: t.writeName, write: t.writeMode, dictation: t.dictationMode },
    listen: 'Oír en chino',
    listenExample: 'Oír el ejemplo en chino',
    exactLabel: 'Exigir tonos',
    exactHelp: chinese.exactHelp,
  });
  assert.equal(quizTexts(chinese).answer.write, 'Escribe el pinyin (puedes usar números: ni3 hao3)');
  assert.equal(quizTexts(chinese).modes.writeName, 'Escribir el pinyin');
});

test('quizTexts del alemán sigue el molde de siempre', () => {
  const texts = quizTexts(german);
  assert.equal(texts.modes.choice, 'Ves una palabra en alemán y eliges su traducción.');
  assert.equal(texts.answer.write, 'Escribe en alemán (con artículo)');
  assert.equal(texts.answer.dictation, 'Escribe lo que oyes');
});

const nihao = { id: 'w1', lang: 'zh', term: '你好', meaning: 'hola', exampleTerm: '', exampleMeaning: '', fields: { pinyin: 'nǐ hǎo' } };

test('failedSummary del chino: caracteres y pinyin, y siempre el significado', () => {
  assert.deepEqual(failedSummary(chinese, { word: nihao, mode: 'dictation', typed: 'ni hao' }),
    { question: '你好 · nǐ hǎo', answer: 'hola', typed: 'ni hao' });
  assert.deepEqual(failedSummary(chinese, { word: nihao, mode: 'write', typed: 'ni' }),
    { question: '你好 · nǐ hǎo', answer: 'hola', typed: 'ni' });
  assert.deepEqual(failedSummary(chinese, { word: nihao, mode: 'choice', typed: null, direction: 'from-es' }),
    { question: '你好 · nǐ hǎo', answer: 'hola', typed: null });
  assert.deepEqual(failedSummary(chinese, { word: nihao, mode: 'choice', typed: null, direction: 'to-es' }),
    { question: '你好 · nǐ hǎo', answer: 'hola', typed: null });
  // Sin pinyin guardado, la pregunta son solo los caracteres
  assert.equal(failedSummary(chinese, { word: { ...nihao, fields: {} }, mode: 'choice', typed: null }).question, '你好');
});

test('failedSummary con francés queda como hoy', () => {
  const eau = { id: 'w2', term: "l'eau", meaning: 'el agua', exampleTerm: "Je bois de l'eau.", exampleMeaning: 'Bebo agua.' };
  assert.deepEqual(failedSummary(french, { word: eau, mode: 'choice', typed: null }),
    { question: "l'eau", answer: 'el agua', typed: null });
  assert.deepEqual(failedSummary(french, { word: eau, mode: 'write', typed: 'leau' }),
    { question: 'el agua', answer: "l'eau", typed: 'leau' });
  assert.deepEqual(failedSummary(french, { word: eau, mode: 'dictation', typed: 'je bois' }),
    { question: "Je bois de l'eau.", answer: 'Bebo agua.', typed: 'je bois' });
  // Sin traducción del ejemplo, la respuesta es la palabra
  assert.equal(failedSummary(french, { word: { ...eau, exampleMeaning: '' }, mode: 'dictation', typed: 'x' }).answer, "l'eau");
});

test('el quiz en chino: dirección por pregunta, dictado, campo de pinyin y opciones al revés', () => {
  const quiz = source('quiz');
  assert.match(quiz, /pickDirection\(language\.choiceDirections, random\)/);
  assert.match(quiz, /speakWord\(dictationText\(word, language\)\)/);
  assert.match(quiz, /expectedAnswer\(word, mode, \{ language, direction \}\)/);
  assert.match(quiz, /expectedAnswer\(currentWord\(\), session\.mode, \{ language \}\)/);
  assert.match(quiz, /'zh-Latn-pinyin'/);
  assert.match(quiz, /quiz-option-reading/);
  assert.match(quiz, /failedSummary\(language, /);
  // El historial no guarda la dirección (P4)
  const entry = quiz.match(/const entry = \{[^}]*\}/)[0];
  assert.doesNotMatch(entry, /direction/);
  // Menos de 4 opciones: los botones que sobran se ocultan
  assert.match(quiz, /button\.hidden = !option/);
});

// --- Chino: lectura (pinyin) en Palabras y Estudiar ---
test('vocabTexts del chino usa termLabel y searchLabel', () => {
  const texts = vocabTexts(chinese);
  assert.equal(texts.term, 'Caracteres');
  assert.equal(texts.search, 'Buscar por caracteres, pinyin o español');
  assert.equal(texts.example, 'Ejemplo en chino (opcional)');
  assert.equal(vocabTexts(german).term, 'Alemán (con artículo si es sustantivo)');
  assert.equal(vocabTexts(italian).search, 'Buscar en italiano o español');
  assert.equal(vocabTexts(french).search, 'Buscar en francés o español');
});

test('readingOf devuelve el pinyin de la palabra y del ejemplo', () => {
  const word = { fields: { pinyin: 'nǐ hǎo', examplePinyin: 'Wǒ hěn hǎo.' } };
  assert.deepEqual(readingOf(chinese, word), { term: 'nǐ hǎo', example: 'Wǒ hěn hǎo.' });
  assert.deepEqual(readingOf(chinese, { fields: { pinyin: 'nǐ hǎo' } }), { term: 'nǐ hǎo', example: null });
  assert.deepEqual(readingOf(german, { fields: { plural: 'die Häuser' } }), { term: null, example: null });
  assert.deepEqual(readingOf(chinese, {}), { term: null, example: null });
});

test('extraLines deja fuera los campos de lectura', () => {
  assert.deepEqual(extraLines(chinese, { fields: { pinyin: 'nǐ hǎo', examplePinyin: 'Wǒ hěn hǎo.' } }), []);
});

test('fieldPlacement: lang por omisión, example para el pinyin del ejemplo', () => {
  const [pinyin, examplePinyin] = chinese.formFields;
  assert.equal(fieldPlacement(examplePinyin), 'example');
  assert.equal(fieldPlacement(pinyin), 'lang');
  assert.equal(fieldPlacement(german.formFields.find((f) => f.key === 'plural')), 'lang');
});

test('index.html tiene los elementos de lectura, ocultos y con lang de pinyin', () => {
  for (const cls of ['detail-reading', 'example-reading', 'study-reading', 'study-example-reading']) {
    assert.match(html, new RegExp(`<p class="${cls}" lang="zh-Latn-pinyin" hidden></p>`));
  }
  assert.match(html, /id="form-example-fields"/);
});

// --- Retoque del quiz: pinyin en la pregunta y en el ejemplo ---
const PINYIN_WORD = { term: '你好', exampleTerm: '你好！', fields: { pinyin: 'nǐ hǎo', examplePinyin: 'Nǐ hǎo!' } };
const ask = (setting, answered, extra = {}) => ({ mode: 'choice', direction: 'to-es', setting, answered, ...extra });

test('pinyin en la pregunta: «siempre» desde el principio; «después» solo tras responder', () => {
  assert.equal(questionReading(chinese, PINYIN_WORD, ask('always', false)), 'nǐ hǎo');
  assert.equal(questionReading(chinese, PINYIN_WORD, ask('after', false)), null);
  assert.equal(questionReading(chinese, PINYIN_WORD, ask('after', true)), 'nǐ hǎo');
});

test('pinyin en la pregunta: nunca en escribir, dictado ni del español a los caracteres', () => {
  const never = [{ mode: 'write', direction: undefined }, { mode: 'dictation', direction: undefined }, { direction: 'from-es' }];
  for (const extra of never) {
    for (const setting of ['always', 'after']) {
      for (const answered of [false, true]) {
        assert.equal(questionReading(chinese, PINYIN_WORD, ask(setting, answered, extra)), null, JSON.stringify([extra, setting, answered]));
      }
    }
  }
});

test('pinyin en la pregunta: sin lectura o sin pinyin no hay línea', () => {
  assert.equal(questionReading(french, PINYIN_WORD, ask('always', true)), null);
  assert.equal(questionReading(chinese, { term: '你好' }, ask('always', true)), null);
});

test('exampleReading: solo con frase de ejemplo y su pinyin, en idiomas con lectura', () => {
  assert.equal(exampleReading(chinese, PINYIN_WORD), 'Nǐ hǎo!');
  assert.equal(exampleReading(chinese, { ...PINYIN_WORD, exampleTerm: '' }), null);
  assert.equal(exampleReading(chinese, { term: '你好', exampleTerm: '你好！', fields: { pinyin: 'nǐ hǎo', examplePinyin: null } }), null);
  assert.equal(exampleReading(chinese, { term: '你好', exampleTerm: '你好！' }), null);
  assert.equal(exampleReading(french, PINYIN_WORD), null);
});

test('el quiz no pisa el lang del pinyin y oculta el ajuste sin lectura o sin palabras', () => {
  const quiz = source('quiz');
  assert.match(quiz, /querySelectorAll\('\[lang\]:not\(\[lang="zh-Latn-pinyin"\]\)'\)/);
  const loop = quiz.indexOf('for (const child of start.children)');
  const hide = quiz.indexOf("$('#quiz-pinyin-setting').hidden = noWords || !language.reading;");
  assert.ok(loop !== -1 && hide > loop, 'el ajuste se oculta después del bucle que muestra los hijos');
  assert.match(readFileSync(new URL('../js/main.js', import.meta.url), 'utf8'), /initQuiz\(\{[^}]*\bbackend\b/);
});

test('el altavoz del ejemplo nombra el idioma en su etiqueta', () => {
  const names = [[french, 'francés'], [italian, 'italiano'], [german, 'alemán'], [chinese, 'chino']];
  for (const [language, name] of names) assert.equal(quizTexts(language).listenExample, `Oír el ejemplo en ${name}`);
});

test('el altavoz del ejemplo lee el texto visible, se oculta sin voz y no responde ni avanza', () => {
  const quiz = source('quiz');
  assert.match(quiz, /exampleListen\.setAttribute\('aria-label', texts\.listenExample\)/);
  assert.match(quiz, /exampleListen\.hidden = voiceReady === false;/);
  assert.match(quiz, /exampleListen\.addEventListener\('click', \(\) => speakWord\(\$\('#quiz-example-fr'\)\.textContent\)\);/);
});
