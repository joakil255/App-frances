// Reglas comunes de las palabras: normalizar, validar, detectar duplicadas, buscar y ordenar.
// Lo propio de cada idioma (artículos, género, orden) llega en «language» (ver js/lang).

const MAX_LENGTH = 200;
const TEXT_FIELDS = ['term', 'meaning', 'exampleTerm', 'exampleMeaning', 'category'];

// Recorta, junta espacios repetidos y usa la forma Unicode NFC
export function normalizeText(value) {
  return String(value ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
}

// Clave para buscar: además quita los acentos («Être» → «etre»)
export function searchKey(text) {
  return normalizeText(text).normalize('NFD').replace(/\p{Diacritic}/gu, '').normalize('NFC')
    .toLowerCase().replace(/’/g, "'");
}

// Palabra de la versión 1 o 2 (fr, es, …) → versión 3. Lo que falte pasa a '', false o null;
// lo demás (id, fechas, lemma, campos desconocidos) se conserva tal cual.
// Una palabra que ya es v3 queda igual: una pestaña con la app vieja puede guardarla con schemaVersion 2.
export function fromLegacyWord(old) {
  const { fr, es, exampleFr, exampleEs, gender, ...rest } = old;
  return {
    ...rest,
    lang: rest.lang ?? 'fr',
    term: fr ?? rest.term ?? '',
    meaning: es ?? rest.meaning ?? '',
    exampleTerm: exampleFr ?? rest.exampleTerm ?? '',
    exampleMeaning: exampleEs ?? rest.exampleMeaning ?? '',
    category: rest.category ?? '',
    needsReview: rest.needsReview ?? false,
    fields: gender !== undefined || !rest.fields ? { gender: gender ?? null } : rest.fields,
  };
}

function cleanWord(input, language) {
  const word = {};
  for (const field of TEXT_FIELDS) word[field] = normalizeText(input[field]);
  if (language) word.term = language.normalizeTerm(input.term);
  if (language?.normalizeExample) word.exampleTerm = language.normalizeExample(input.exampleTerm);
  word.fields = language ? language.cleanFields(input.fields ?? {}) : {};
  word.needsReview = Boolean(input.needsReview);
  word.lang = input.lang ?? language?.code;
  word.lemma = language ? language.lemmaOf(word.term, word.fields) : '';
  return word;
}

// Devuelve { ok, errors, word }. errors tiene un mensaje por campo con problema.
// Las duplicadas se buscan solo entre las palabras del mismo idioma.
export function validateWord(input, { language, existingWords = [], ownId = null }) {
  const word = cleanWord(input, language);
  const errors = {};
  const name = language ? language.name.toLowerCase() : '';

  for (const field of TEXT_FIELDS) {
    if (word[field].length > MAX_LENGTH) errors[field] = 'Máximo 200 caracteres.';
  }
  if (!word.term) errors.term = `Escribe la palabra en ${name}.`;
  if (!word.meaning) errors.meaning = 'Escribe la traducción al español.';
  if (word.exampleTerm && !word.exampleMeaning) errors.exampleMeaning = 'Falta la traducción del ejemplo.';
  if (word.exampleMeaning && !word.exampleTerm) errors.exampleTerm = `Falta el ejemplo en ${name}.`;
  if (!language || word.lang !== language.code) {
    errors.lang = 'Idioma no admitido.';
    return { ok: false, errors, word };
  }

  // Si la palabra ya tiene un error, el idioma no la revisa (solo sus campos y el ejemplo)
  Object.assign(errors, language.validateFields(errors.term ? '' : word.term, word.fields, { exampleTerm: word.exampleTerm }));

  if (word.term && !errors.term) {
    const key = language.duplicateKey(word.term, word.fields);
    const clash = existingWords.some((other) => other.id !== ownId && other.lang === word.lang
      && language.duplicateKey(other.term, other.fields) === key);
    if (clash) errors.term = `«${word.term}» ya está en tu lista.`;
  }

  return { ok: Object.keys(errors).length === 0, errors, word };
}

export function sortWords(words, language) {
  const { collator } = language;
  return [...words].sort((a, b) => collator.compare(language.sortKey(a.term, a.fields), language.sortKey(b.term, b.fields))
    || collator.compare(a.term, b.term));
}

// category: 'all', '' (sin categoría) o un nombre. gender: 'all', 'm', 'f' o 'none' (mira fields.gender).
export function filterWords(words, { query = '', category = 'all', gender = 'all' } = {}, language) {
  // El idioma puede preparar la consulta (el chino pasa «ni3» a «nǐ»)
  const q = searchKey(language.normalizeQuery?.(query) ?? query);
  const matches = words.filter((word) => {
    const wordGender = word.fields?.gender;
    if (category !== 'all' && (word.category || '') !== category) return false;
    if (gender === 'none' ? wordGender : gender !== 'all' && wordGender !== gender) return false;
    if (!q) return true;
    return [word.term, word.meaning, ...language.searchTexts(word)].some((text) => searchKey(text).includes(q));
  });
  return sortWords(matches, language);
}

export function categoriesOf(words, language) {
  const unique = new Set(words.map((w) => w.category).filter(Boolean));
  return [...unique].sort(language.collator.compare);
}

export function wordsOfLang(words, code) {
  return words.filter((word) => word.lang === code);
}
