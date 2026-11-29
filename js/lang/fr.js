// Idioma francés: todas las reglas propias del francés (artículo, género, apóstrofo)
import { normalizeText } from '../lib/words.js';
import { checkAnswer } from '../lib/answer-check.js';

// Artículo al principio: «le », «la », «les », «un », «une », «des » o «l'»
const ARTICLE = /^(?:(le|la|les|un|une|des)\s|(l)['’])/i;
const ARTICLE_GENDER = { le: 'm', un: 'm', la: 'f', une: 'f' };

// Palabra francesa: apóstrofo recto y sin espacios a su lado («l’ ami» → «l'ami»)
export function normalizeFrenchWord(value) {
  return normalizeText(value).replace(/[’‘ʼ]/g, "'").replace(/\s*'\s*/g, "'");
}

// Clave para detectar duplicadas: sin mayúsculas ni espacios de más; los acentos cuentan
export function duplicateKey(fr) {
  return normalizeFrenchWord(fr).toLowerCase();
}

// Forma base: solo con género (sustantivo) pierde un artículo inicial.
// Sin APIs del navegador: el Worker también la usa.
export function lemmaOf(fr, gender) {
  const key = normalizeFrenchWord(fr).toLowerCase();
  return gender ? key.replace(/^(?:(?:le|la|les|un|une|des) |l')/, '') : key;
}

function parseGender(value) {
  const key = normalizeText(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (key === '') return { value: null };
  if (key === 'm' || key === 'masculino') return { value: 'm' };
  if (key === 'f' || key === 'femenino') return { value: 'f' };
  return { value: null, problem: 'El género debe ser m, f o estar vacío.' };
}

export const french = {
  code: 'fr',
  name: 'Francés',
  htmlLang: 'fr',
  voiceLang: 'fr-FR',
  collator: new Intl.Collator('fr', { sensitivity: 'base' }),
  fieldKeys: ['gender'],
  formFields: [{
    key: 'gender', label: 'Género', kind: 'choice',
    options: [{ value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: '', label: 'Sin género' }],
  }],
  adjectiveFem: 'francesa',
  deck: { url: 'data/a1-deck.json', name: '100 palabras A1' },
  formHints: { accent: 'el acento' },
  exactLabel: 'Exigir acentos',
  exactHelp: 'Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.',
  normalizeTerm: normalizeFrenchWord,
  cleanFields(raw) {
    const gender = raw.gender;
    return { gender: gender === '' || gender == null ? null : gender };
  },
  // Devuelve un mensaje por campo con problema: 'term' o 'gender'
  validateFields(term, fields) {
    const errors = {};
    const { gender } = fields;
    if (gender !== null && gender !== 'm' && gender !== 'f') {
      errors.gender = 'El género debe ser masculino, femenino o sin género.';
    } else if (gender && term) {
      const match = term.match(ARTICLE);
      if (!match) {
        errors.term = "Con género, escribe el artículo: le, la, l', les, un, une o des.";
      } else {
        const article = (match[1] || match[2]).toLowerCase();
        const articleGender = ARTICLE_GENDER[article];
        if (articleGender && articleGender !== gender) {
          const name = articleGender === 'f' ? 'femenino' : 'masculino';
          errors.gender = `«${article}» es ${name}: cambia el género o el artículo.`;
        }
      }
    }
    return errors;
  },
  lemmaOf: (term, fields) => lemmaOf(term, fields.gender),
  duplicateKey: (term) => duplicateKey(term),
  // Sin el artículo inicial, para ordenar («la maison» va en la M)
  sortKey: (term) => normalizeText(term).replace(ARTICLE, ''),
  searchTexts: () => [],
  checkAnswer,
  csv: {
    term: 'frances',
    meaning: 'espanol',
    exampleTerm: 'ejemplo_frances',
    exampleMeaning: 'ejemplo_espanol',
    fields: [{ column: 'genero', key: 'gender', parse: parseGender, format: (value) => value ?? '' }],
  },
};
