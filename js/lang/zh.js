// Idioma chino (mandarín): caracteres sin espacios y pinyin con tonos, escrito con marcas o con números
import { normalizeText } from '../lib/words.js';
import { normalizeAnswer } from '../lib/answer-check.js';

const MAX_LENGTH = 200;
// Marcas combinantes de los tonos 1 a 4: macrón, agudo, carón y grave
const TONE_MARKS = [0x304, 0x301, 0x30c, 0x300].map((code) => String.fromCharCode(code));
const ANY_TONE_MARK = new RegExp(`[${TONE_MARKS.join('')}]`, 'g');
// Núcleo de cada sílaba en forma NFD: vocales seguidas, con sus marcas y la diéresis de la ü
const NUCLEUS = new RegExp(`[aeiou][aeiou${TONE_MARKS.join('')}${String.fromCharCode(0x308)}]*`, 'g');
// Sílaba con número de tono: «ni3», «lv4», «lu:4»
const NUMBERED_SYLLABLE = /[A-Za-züÜvV:]+[1-5]/g;
const HAN = /\p{Script=Han}/u;
// Letras, vocales con tono, ü, números del 1 al 5, espacios, apóstrofo y guion
const PINYIN_CHARS = "a-zA-ZāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüĀÁǍÀĒÉĚÈĪÍǏÌŌÓǑÒŪÚǓÙǕǗǙǛÜ1-5 '’\\-";
const PINYIN = new RegExp(`^[${PINYIN_CHARS}]+$`);
// El pinyin del ejemplo es una frase: admite también la puntuación común
const EXAMPLE_PINYIN = new RegExp(`^[${PINYIN_CHARS}.,;:!?¿¡"“”«»()…]+$`);
// ü (NFD: u + diéresis) tras j, q, x, y: ahí se escribe u
const JQXY_UMLAUT = new RegExp(`([jqxy])u${String.fromCharCode(0x308)}`, 'g');
const INVALID_PINYIN = 'El pinyin solo lleva letras, tonos (ā á ǎ à o 1 a 5) y espacios.';

// Pone la marca del tono en la vocal que toca: a/e, la o de «ou» o la última vocal
function markSyllable(syllable) {
  const tone = Number(syllable.slice(-1));
  let letters = syllable.slice(0, -1).replace(/u:/g, 'ü').replace(/U:/g, 'Ü').replace(/v/g, 'ü').replace(/V/g, 'Ü');
  // Justo tras j, q, x, y la ü se escribe u: «qv4» → «qù» (ninguna sílaba acaba en esas letras)
  letters = letters.replace(/([jqxy])([üÜ])/gi, (_, initial, umlaut) => initial + (umlaut === 'ü' ? 'u' : 'U'));
  if (tone === 5) return letters;
  const lower = letters.toLowerCase();
  let index = lower.search(/[ae]/);
  if (index === -1) index = lower.indexOf('ou');
  if (index === -1) index = lower.search(/[aeiouü][^aeiouü]*$/);
  if (index === -1) return syllable; // sin vocal: se deja igual
  return letters.slice(0, index + 1) + TONE_MARKS[tone - 1] + letters.slice(index + 1);
}

// «ni3 hao3» → «nǐ hǎo»; conserva mayúsculas y lo que no es una sílaba con número
export function toToneMarks(text) {
  return String(text ?? '').normalize('NFC').replace(NUMBERED_SYLLABLE, markSyllable).normalize('NFC');
}

// «nǐ hǎo» → «ni hao» (la ü se conserva)
export function stripTones(text) {
  return String(text ?? '').normalize('NFD').replace(ANY_TONE_MARK, '').normalize('NFC');
}

// Forma comparable del pinyin: tonos con marcas, minúsculas, ü unificada y sin espacios, apóstrofos, guiones ni puntuación ancha
function pinyinKey(text) {
  const lower = toToneMarks(text).normalize('NFC').toLowerCase().replace(/u:/g, 'ü').replace(/v/g, 'ü');
  const folded = lower.normalize('NFD').replace(JQXY_UMLAUT, '$1u').normalize('NFC');
  return normalizeAnswer(folded).replace(/[\s'\-\u2011。，？！：；、]/g, '');
}

// Igual → acierto; igual sin tonos → aviso de tono; si no, fallo. «lu» no es «lü».
function checkPinyin(typed, expected, { requireAccents }) {
  const answer = pinyinKey(typed);
  const target = pinyinKey(expected);
  if (answer === '') return { correct: false, accentOnly: false };
  if (answer === target) return { correct: true, accentOnly: false };
  if (stripTones(answer) === stripTones(target)) return { correct: !requireAccents, accentOnly: true, formHint: 'accent' };
  return { correct: false, accentOnly: false };
}

// Caracteres: NFC y sin ningún espacio; la puntuación ancha se conserva
function normalizeHan(value) {
  return String(value ?? '').normalize('NFC').replace(/\s+/g, '');
}

// Pinyin: espacios juntos y números pasados a marcas; vacío → null
function cleanPinyin(value) {
  const text = normalizeText(value);
  return text === '' ? null : toToneMarks(text);
}

function pinyinProblem(value, pattern) {
  if (value.length > MAX_LENGTH) return 'Máximo 200 caracteres.';
  return pattern.test(value) ? null : INVALID_PINYIN;
}

// Tono de cada sílaba: 1 a 4 según la marca, 5 si no tiene
function tonesOf(pinyin) {
  const nuclei = pinyin.normalize('NFD').toLowerCase().match(NUCLEUS) ?? [];
  return nuclei.map((nucleus) => TONE_MARKS.findIndex((mark) => nucleus.includes(mark)) + 1 || 5).join('');
}

const parseText = (value) => ({ value: normalizeText(value) || null });
const formatText = (value) => value ?? '';

export const chinese = {
  code: 'zh',
  name: 'Chino',
  htmlLang: 'zh-Hans',
  voiceLang: 'zh-CN',
  // Solo ordena claves de pinyin y categorías en español
  collator: new Intl.Collator('es', { sensitivity: 'base', numeric: true }),
  fieldKeys: ['pinyin', 'examplePinyin'],
  reading: { term: 'pinyin', example: 'examplePinyin' },
  termLabel: 'Caracteres',
  searchLabel: 'Buscar por caracteres, pinyin o español',
  voiceAvoid: ['zh-HK', 'zh-MO', 'yue'],
  voiceAlternates: ['cmn-CN', 'cmn-Hans-CN'],
  formFields: [
    { key: 'pinyin', label: 'Pinyin', kind: 'text', hint: 'Puedes escribir números: ni3 hao3.' },
    { key: 'examplePinyin', label: 'Pinyin del ejemplo', kind: 'text', placement: 'example' },
  ],
  adjectiveFem: 'china',
  deck: { url: 'data/zh-deck.json', name: '20 palabras HSK 1' },
  formHints: { accent: 'el tono' },
  exactLabel: 'Exigir tonos',
  exactHelp: 'Si no los exiges, «ni hao» por «nǐ hǎo» cuenta como acierto, con un aviso.',
  normalizeTerm: normalizeHan,
  normalizeExample: normalizeHan,
  // El pinyin de la palabra va en minúsculas; el del ejemplo conserva mayúsculas y puntuación
  cleanFields(raw) {
    const pinyin = cleanPinyin(raw.pinyin);
    return { pinyin: pinyin && pinyin.toLowerCase(), examplePinyin: cleanPinyin(raw.examplePinyin) };
  },
  // Devuelve un mensaje por campo con problema: 'term', 'pinyin', 'examplePinyin' o 'exampleTerm'
  validateFields(term, fields, { exampleTerm } = {}) {
    const errors = {};
    const { pinyin, examplePinyin } = fields;
    if (term && !HAN.test(term)) errors.term = 'Escribe la palabra en caracteres chinos.';
    if (!pinyin) errors.pinyin = 'Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.';
    else if (pinyinProblem(pinyin, PINYIN)) errors.pinyin = pinyinProblem(pinyin, PINYIN);
    if (examplePinyin) {
      const problem = pinyinProblem(examplePinyin, EXAMPLE_PINYIN);
      if (problem) errors.examplePinyin = problem;
      if (!exampleTerm) errors.exampleTerm = 'Falta el ejemplo en chino.';
    } else if (exampleTerm) {
      errors.examplePinyin = 'Escribe el pinyin del ejemplo.';
    }
    return errors;
  },
  lemmaOf: (term) => normalizeHan(term),
  // Caracteres más pinyin con tonos: «行 xíng» y «行 háng» son palabras distintas
  duplicateKey: (term, fields) => `${normalizeHan(term)} ${fields?.pinyin ?? ''}`,
  // Pinyin sin tonos, espacios ni apóstrofos y, para desempatar, los tonos (1 a 4 y luego el neutro)
  sortKey(term, fields) {
    const pinyin = fields?.pinyin;
    if (!pinyin) return normalizeHan(term);
    return `${stripTones(pinyin).replace(/[\s'’]/g, '')} ${tonesOf(pinyin)}`;
  },
  // El pinyin y el pinyin junto: el núcleo ya quita los tonos, así «nihao» encuentra «nǐ hǎo»
  searchTexts: (word) => {
    const pinyin = word.fields?.pinyin;
    return pinyin ? [pinyin, pinyin.replace(/[\s'’-]/g, '')] : [];
  },
  checkAnswer: checkPinyin,
  // Quiz: se escribe el pinyin; el dictado lee los caracteres y no necesita ejemplo
  quizExpected: (word) => word.fields.pinyin,
  dictationText: (word) => word.term,
  dictationNeedsExample: false,
  choiceDirections: ['to-es', 'from-es'],
  // En Palabras, «ni3» busca «nǐ»
  normalizeQuery: (text) => toToneMarks(text),
  quizTexts: {
    choiceMode: 'Ves caracteres o un significado y eliges la respuesta.',
    writeName: 'Escribir el pinyin',
    writeMode: 'Ves el significado y escribes el pinyin con tonos.',
    dictationMode: 'Oyes una palabra en chino y escribes su pinyin.',
    answerLabel: 'Escribe el pinyin (puedes usar números: ni3 hao3)',
  },
  csv: {
    term: 'chino',
    meaning: 'espanol',
    exampleTerm: 'ejemplo_chino',
    exampleMeaning: 'ejemplo_espanol',
    fields: [
      { column: 'pinyin', key: 'pinyin', parse: parseText, format: formatText },
      { column: 'ejemplo_pinyin', key: 'examplePinyin', parse: parseText, format: formatText },
    ],
  },
};
