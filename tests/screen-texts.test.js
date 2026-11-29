// Textos y campos de Palabras, Estudiar y Quiz según el idioma activo (Etapa 18, entrega 2)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { french } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';
import { fake } from './helpers/fake-language.js';
import { vocabTexts, choiceInputs, hasGenderField, importLangNote } from '../js/screens/vocabulary.js';
import { directionLabels, studyTexts } from '../js/screens/study.js';
import { quizTexts } from '../js/screens/quiz.js';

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

test('con italiano, las etiquetas dicen el idioma y no hay botón del mazo', () => {
  assert.deepEqual(vocabTexts(italian), {
    term: 'Italiano (con artículo si es sustantivo)',
    example: 'Ejemplo en italiano (opcional)',
    search: 'Buscar en italiano o español',
    deck: null,
  });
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

test('el aviso del idioma al importar sale solo con más de un idioma en uso', () => {
  assert.equal(importLangNote(null, 3, 'Francés'), null); // aún sin cargar: como si solo hubiera uno
  assert.equal(importLangNote([], 3, 'Francés'), null);
  assert.equal(importLangNote(['fr'], 3, 'Francés'), null);
  assert.equal(importLangNote(['fr', 'it'], 3, 'Francés'), 'Se añadirán 3 palabras a Francés.');
  assert.equal(importLangNote(['fr', 'it'], 1, 'Francés'), 'Se añadirá 1 palabra a Francés.');
  assert.equal(importLangNote(['fr', 'it'], 0, 'Italiano'), 'Se añadirán 0 palabras a Italiano.');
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
  assert.match(vocab, /importLangNote\(getInUse\(\)/);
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
