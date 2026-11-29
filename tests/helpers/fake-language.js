// Idioma de prueba sin campos propios, para comprobar que el contrato no depende del francés
import { normalizeText } from '../../js/lib/words.js';
import { checkAnswer } from '../../js/lib/answer-check.js';

export const fake = {
  code: 'xx',
  name: 'Prueba',
  htmlLang: 'xx',
  voiceLang: 'xx-XX',
  collator: new Intl.Collator('en', { sensitivity: 'base' }),
  fieldKeys: [],
  formFields: [],
  adjectiveFem: 'de prueba',
  deck: null,
  normalizeTerm: normalizeText,
  cleanFields: () => ({}),
  validateFields: () => ({}),
  lemmaOf: (term) => normalizeText(term).toLowerCase(),
  duplicateKey: (term) => normalizeText(term).toLowerCase(),
  sortKey: (term) => normalizeText(term),
  searchTexts: () => [],
  checkAnswer,
  csv: { term: 'palabra_xx', meaning: 'espanol', exampleTerm: 'ejemplo_xx', exampleMeaning: 'ejemplo_espanol', fields: [] },
};

// Registro de prueba con los idiomas dados
export function registryWith(...languages) {
  return {
    get: (code) => languages.find((l) => l.code === code) ?? null,
    codes: () => languages.map((l) => l.code),
  };
}
