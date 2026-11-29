// Idioma italiano: reglas propias (artículo, género, apóstrofo en lugar de acento)
import { normalizeText } from '../lib/words.js';
import { checkAnswer } from '../lib/answer-check.js';

// Artículo al principio: «il », «lo », «la »… o «l'» / «un'»
const ARTICLE = /^(?:(il|lo|i|gli|la|le|un|uno|una)\s|(l|un)['’])/i;
// «l'» no indica género; «un'» es femenino
const ARTICLE_GENDER = { il: 'm', lo: 'm', i: 'm', gli: 'm', un: 'm', uno: 'm', la: 'f', le: 'f', una: 'f', "un'": 'f' };
// Vocal + apóstrofo al final de palabra («e'», «perche'», «po'»)
const FINAL_APOSTROPHE = /([aeiouàèéìòù])['’‘ʼ](?=\s|$|[.,;:!?])/gi;

// Palabra italiana: apóstrofo recto. Tras consonante (elisión) se pega la palabra siguiente («l’ amico» → «l'amico»);
// tras vocal (truncamiento) se conserva el espacio («un po' di pane»)
export function normalizeItalianWord(value) {
  return normalizeText(value).replace(/[’‘ʼ]/g, "'").replace(/\s*'/g, "'").replace(/([^aeiouàèéìòù\s])'\s+/gi, "$1'");
}

function parseGender(value) {
  const key = normalizeText(value).normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  if (key === '') return { value: null };
  if (key === 'm' || key === 'masculino') return { value: 'm' };
  if (key === 'f' || key === 'femenino') return { value: 'f' };
  return { value: null, problem: 'El género debe ser m, f o estar vacío.' };
}

// «e'» → «e»: quita el apóstrofo final que sustituye a un acento
const dropFinalApostrophe = (text) => String(text ?? '').replace(FINAL_APOSTROPHE, '$1');

// Compara; si falla, reintenta sin los apóstrofos finales (cuenta como error solo de acento)
function checkItalianAnswer(typed, expected, options) {
  const result = checkAnswer(typed, expected, options);
  if (result.correct || result.accentOnly) return result;
  const stripped = checkAnswer(dropFinalApostrophe(typed), dropFinalApostrophe(expected), options);
  if (stripped.correct || stripped.accentOnly) return { correct: !options.requireAccents, accentOnly: true };
  return result;
}

export const italian = {
  code: 'it',
  name: 'Italiano',
  htmlLang: 'it',
  voiceLang: 'it-IT',
  collator: new Intl.Collator('it', { sensitivity: 'base' }),
  fieldKeys: ['gender'],
  formFields: [{
    key: 'gender', label: 'Género', kind: 'choice',
    options: [{ value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: '', label: 'Sin género' }],
  }],
  adjectiveFem: 'italiana',
  deck: { url: 'data/it-deck.json', name: '20 palabras A1' },
  formHints: { accent: 'el acento' },
  exactLabel: 'Exigir acentos',
  exactHelp: 'Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.',
  normalizeTerm: normalizeItalianWord,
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
        errors.term = "Con género, escribe el artículo: il, lo, i, gli, un, uno (masculinos); la, le, una, un' (femeninos) o l'.";
      } else {
        const article = (match[1] || (match[2].toLowerCase() === 'un' ? "un'" : "l'")).toLowerCase();
        const articleGender = ARTICLE_GENDER[article];
        if (articleGender && articleGender !== gender) {
          const name = articleGender === 'f' ? 'femenino' : 'masculino';
          errors.gender = `«${article}» es ${name}: cambia el género o el artículo.`;
        }
      }
    }
    return errors;
  },
  // Solo con género (sustantivo) pierde un artículo inicial
  lemmaOf(term, fields) {
    const key = normalizeItalianWord(term).toLowerCase();
    return fields.gender ? key.replace(/^(?:(?:il|lo|i|gli|la|le|un|uno|una) |l'|un')/, '') : key;
  },
  duplicateKey: (term) => normalizeItalianWord(term).toLowerCase(),
  // Sin el artículo inicial, para ordenar («lo zaino» va en la Z)
  sortKey: (term) => normalizeText(term).replace(ARTICLE, ''),
  searchTexts: () => [],
  checkAnswer: checkItalianAnswer,
  csv: {
    term: 'italiano',
    meaning: 'espanol',
    exampleTerm: 'ejemplo_italiano',
    exampleMeaning: 'ejemplo_espanol',
    fields: [{ column: 'genero', key: 'gender', parse: parseGender, format: (value) => value ?? '' }],
  },
};
