// Idioma alemán: artículos der/die/das, neutro, plural, mayúscula del sustantivo, diéresis y ß
import { normalizeText } from '../lib/words.js';
import { normalizeAnswer, foldAccents } from '../lib/answer-check.js';

// Artículo al principio: «der », «die » o «das »
const ARTICLE = /^(der|die|das)\s/i;
const ARTICLE_GENDER = { der: 'm', die: 'f', das: 'n' };
const GENDER_NAME = { m: 'masculino', f: 'femenino', n: 'neutro' };
const MAX_LENGTH = 200;
// El plural lleva «die» y una mayúscula
const PLURAL = /^die \p{Lu}/u;

// ä→ae, ö→oe, ü→ue, ß→ss (la forma de escribirlos sin teclado alemán)
const TRANSLIT = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss', 'Ä': 'Ae', 'Ö': 'Oe', 'Ü': 'Ue', 'ẞ': 'SS' };
const translit = (text) => text.replace(/[äöüßÄÖÜẞ]/g, (char) => TRANSLIT[char]);

// Palabra alemana: espacios juntos y el artículo inicial en minúscula; el resto se conserva
export function normalizeGermanWord(value) {
  return normalizeText(value).replace(/^(der|die|das)(?= )/i, (article) => article.toLowerCase());
}

function parseGender(value) {
  const key = normalizeText(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (key === '') return { value: null };
  if (key === 'm' || key === 'masculino') return { value: 'm' };
  if (key === 'f' || key === 'femenino') return { value: 'f' };
  if (key === 'n' || key === 'neutro') return { value: 'n' };
  return { value: null, problem: 'El género debe ser m, f, n o estar vacío.' };
}

// Plural: texto o vacío; «die» inicial en minúscula (en cualquier caso)
function cleanPlural(value) {
  const text = normalizeText(value).replace(/^die(?= )/i, 'die');
  return text === '' ? null : text;
}

// Compara en la forma de respuesta: mayúsculas conservadas y artículo inicial en minúscula
function answerForm(text) {
  return normalizeAnswer(text, { keepCase: true }).replace(/^(der|die|das)(?= )/i, (article) => article.toLowerCase());
}

function checkGermanAnswer(typed, expected, { requireAccents }) {
  const answer = answerForm(typed);
  const target = answerForm(expected);
  if (answer === '') return { correct: false, accentOnly: false };
  if (translit(answer) === translit(target)) return { correct: true, accentOnly: false };
  const warn = (formHint) => ({ correct: !requireAccents, accentOnly: true, formHint });
  if (translit(answer).toLowerCase() === translit(target).toLowerCase()) return warn('case');
  // ß y «ss» se igualan: «Madchen heisst» vale por «Mädchen heißt»
  const loose = (text) => foldAccents(text.toLowerCase().replace(/ß|ss/g, 's'));
  if (loose(answer) === loose(target)) return warn('accent');
  return { correct: false, accentOnly: false };
}

export const german = {
  code: 'de',
  name: 'Alemán',
  htmlLang: 'de',
  voiceLang: 'de-DE',
  collator: new Intl.Collator('de', { sensitivity: 'base' }),
  fieldKeys: ['gender', 'plural'],
  formFields: [
    {
      key: 'gender', label: 'Género', kind: 'choice',
      options: [{ value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: 'n', label: 'Neutro' }, { value: '', label: 'Sin género' }],
    },
    { key: 'plural', label: 'Plural (opcional)', kind: 'text', display: 'Plural' },
  ],
  adjectiveFem: 'alemana',
  deck: { url: 'data/de-deck.json', name: '20 palabras A1-A2' },
  formHints: { accent: 'la diéresis o la ß', case: 'la mayúscula' },
  exactLabel: 'Exigir diéresis, ß y mayúsculas',
  exactHelp: 'Si no las exiges, «Hauser» por «Häuser» o «haus» por «Haus» cuenta como acierto, con un aviso.',
  normalizeTerm: normalizeGermanWord,
  cleanFields(raw) {
    const gender = raw.gender;
    return { gender: gender === '' || gender == null ? null : gender, plural: cleanPlural(raw.plural) };
  },
  // Devuelve un mensaje por campo con problema: 'term', 'gender' o 'plural'
  validateFields(term, fields) {
    const errors = {};
    const { gender, plural } = fields;
    if (gender !== null && gender !== 'm' && gender !== 'f' && gender !== 'n') {
      errors.gender = 'El género debe ser masculino, femenino, neutro o sin género.';
    } else if (gender && term) {
      const match = term.match(ARTICLE);
      if (!match) {
        errors.term = 'Con género, escribe el artículo: der (masculino), die (femenino) o das (neutro).';
      } else {
        const article = match[1].toLowerCase();
        if (ARTICLE_GENDER[article] !== gender) {
          errors.gender = `«${article}» es ${GENDER_NAME[ARTICLE_GENDER[article]]}: cambia el género o el artículo.`;
        } else if (!/^\p{Lu}/u.test(term.slice(match[0].length))) {
          errors.term = 'En alemán los sustantivos van con mayúscula: der Hund.';
        }
      }
    }
    if (plural && plural.length > MAX_LENGTH) errors.plural = 'Máximo 200 caracteres.';
    else if (plural && !PLURAL.test(plural)) errors.plural = 'El plural lleva «die» y mayúscula: die Häuser.';
    return errors;
  },
  // Solo con género (sustantivo) pierde el artículo inicial; la mayúscula se conserva
  lemmaOf(term, fields) {
    const key = normalizeGermanWord(term);
    return fields.gender ? key.replace(ARTICLE, '') : key;
  },
  // Distingue el artículo y la mayúscula («der See» ≠ «die See», «die Weise» ≠ «weise»)
  duplicateKey: (term) => normalizeGermanWord(term),
  // Sin el artículo inicial, para ordenar («das Auto» va en la A)
  sortKey: (term) => normalizeText(term).replace(ARTICLE, ''),
  // El plural y las formas sin diéresis ni ß («strasse», «haeuser»)
  searchTexts: (word) => [word.term && translit(word.term), word.fields?.plural, word.fields?.plural && translit(word.fields.plural)]
    .filter(Boolean),
  checkAnswer: checkGermanAnswer,
  csv: {
    term: 'aleman',
    meaning: 'espanol',
    exampleTerm: 'ejemplo_aleman',
    exampleMeaning: 'ejemplo_espanol',
    fields: [
      { column: 'genero', key: 'gender', parse: parseGender, format: (value) => value ?? '' },
      { column: 'plural', key: 'plural', parse: (value) => ({ value: normalizeText(value) || null }), format: (value) => value ?? '' },
    ],
  },
};
