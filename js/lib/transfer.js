// Importar y exportar el vocabulario en JSON y CSV.
// La importación nunca cambia nada: solo lee el archivo y prepara un plan
// (nuevas, duplicadas, inválidas) para que el usuario decida.
import { parseCsv, toCsv, CsvError } from './csv.js';
import { validateWord, fromLegacyWord, sortWords, searchKey, wordsOfLang } from './words.js';

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

const JSON_FORMAT = 'app-frances-vocabulario';
const UNKNOWN_LANG = 'Este archivo es de un idioma que la app no tiene.';
// Columnas genéricas del CSV: van al idioma activo
const GENERIC_COLUMNS = { term: 'palabra', meaning: 'significado', exampleTerm: 'ejemplo', exampleMeaning: 'ejemplo_significado' };
const TEXT_KEYS = ['term', 'meaning', 'exampleTerm', 'exampleMeaning'];
// Orden en que se muestran los motivos de una fila inválida (los campos del idioma van antes de lang)
const FIELD_ORDER = ['term', 'meaning', 'exampleTerm', 'exampleMeaning', 'category'];
// Celdas que una hoja de cálculo ejecutaría como fórmula
const FORMULA_START = /^[=+\-@]/;

// Lo que se guarda de cada palabra en el JSON: lemma siempre calculado; sin id ni fechas
function pick(word, language) {
  const fields = word.fields ?? {};
  return {
    term: word.term ?? '',
    meaning: word.meaning ?? '',
    exampleTerm: word.exampleTerm ?? '',
    exampleMeaning: word.exampleMeaning ?? '',
    category: word.category ?? '',
    needsReview: word.needsReview ?? false,
    fields,
    lemma: language.lemmaOf(word.term, fields),
  };
}

// Exporta solo las palabras del idioma; el idioma va una vez, en el archivo
export function exportJson(words, now, language) {
  const data = {
    format: JSON_FORMAT,
    version: 3,
    lang: language.code,
    exportedAt: now.toISOString(),
    words: sortWords(wordsOfLang(words, language.code), language).map((word) => pick(word, language)),
  };
  return JSON.stringify(data, null, 2) + '\n';
}

// Una celda que empieza por = + - @ se exporta con ' delante para que no sea fórmula
function guardCell(value) {
  const text = String(value ?? '');
  return FORMULA_START.test(text) ? `'${text}` : text;
}

// Las columnas del idioma (en francés: frances, espanol, …) dicen de qué idioma es el archivo
export function exportCsv(words, language) {
  const { csv } = language;
  const header = [...TEXT_KEYS.map((key) => csv[key]), 'categoria', ...csv.fields.map((f) => f.column), 'revisar'];
  const rows = sortWords(wordsOfLang(words, language.code), language).map((w) => [
    ...TEXT_KEYS.map((key) => w[key]), w.category, ...csv.fields.map((f) => f.format(w.fields?.[f.key])),
    w.needsReview ? 'si' : '',
  ].map(guardCell));
  return toCsv([header, ...rows]);
}

export function exportFileName(kind, now) {
  const pad = (n) => String(n).padStart(2, '0');
  return `vocabulario-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.${kind}`;
}

const NEWER_VERSION = 'Este archivo es de una versión más nueva de la app. Actualízala y vuelve a intentarlo.';
const fatal = (message) => ({ fatal: message, rows: [], ignoredColumns: [], lang: null });

// Devuelve { fatal, rows: [{ row, input, problems }], ignoredColumns, lang }.
// lang es el idioma al que van las palabras: el que declara el archivo o, si no, el de sus columnas.
export function readImport(text, fileName, { activeLang, languages }) {
  const extension = String(fileName).toLowerCase().split('.').pop();
  if (extension !== 'json' && extension !== 'csv') return fatal('Solo se pueden importar archivos .json o .csv.');
  if (text.replace(/^\uFEFF/, '').trim() === '') return fatal('El archivo está vacío.');
  if (text.includes('\uFFFD')) {
    return fatal('El archivo no está en UTF-8. Guárdalo como «CSV UTF-8» y vuelve a intentarlo.');
  }
  return extension === 'json' ? readJson(text, languages) : readCsv(text, { activeLang, languages });
}

function readJson(text, languages) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return fatal('El archivo JSON no se puede leer.');
  }
  if (!data || data.format !== JSON_FORMAT || !Array.isArray(data.words)) {
    return fatal('Este JSON no es una exportación de la app.');
  }
  // Una versión más nueva (o un 3 escrito como texto) no se puede leer con seguridad
  if (Number(data.version) >= 3 && data.version !== 3) return fatal(NEWER_VERSION);
  // v3 declara su idioma; v1 y v2 (fr, es, …) son de francés
  const isV3 = data.version === 3;
  const language = languages.get(isV3 ? data.lang : 'fr');
  if (!language) return fatal(UNKNOWN_LANG);
  if (data.words.length === 0) return fatal('El archivo no tiene palabras.');
  const rows = data.words.map((item, index) => {
    const raw = item && typeof item === 'object' ? item : {};
    // Una palabra con otro lang no se reetiqueta: validateWord la marca como inválida
    return { row: index + 1, input: isV3 ? { lang: language.code, ...raw } : fromLegacyWord(raw), problems: [] };
  });
  return { fatal: null, rows, ignoredColumns: [], lang: language.code };
}

// «Ejemplo francés» → «ejemplo_frances»
function columnKey(header) {
  return searchKey(header).replace(/[\s-]+/g, '_');
}

// Quita el ' que pusimos al exportar delante de una posible fórmula
function unguardCell(value) {
  return /^'[=+\-@]/.test(value) ? value.slice(1) : value;
}

function parseReview(value) {
  const key = searchKey(value);
  if (['', 'no', '0', 'false'].includes(key)) return { needsReview: false };
  if (['si', '1', 'true'].includes(key)) return { needsReview: true };
  return { needsReview: false, problem: 'La columna revisar debe ser sí, no o estar vacía.' };
}

// El idioma lo decide la columna de palabra: la de un idioma (frances, …) o, si no hay,
// la genérica «palabra», que va al idioma activo. Devuelve { language, names }.
function csvLanguage(keys, { activeLang, languages }) {
  const code = languages.codes().find((c) => keys.includes(languages.get(c).csv.term));
  if (code) return { language: languages.get(code), names: languages.get(code).csv };
  const language = languages.get(activeLang);
  return { language, names: keys.includes(GENERIC_COLUMNS.term) ? GENERIC_COLUMNS : language.csv };
}

function readCsv(text, options) {
  let records;
  try {
    ({ records } = parseCsv(text));
  } catch (error) {
    if (error instanceof CsvError) return fatal(`Hay unas comillas sin cerrar en la línea ${error.line}.`);
    throw error;
  }

  const [header, ...dataRecords] = records;
  const { language, names } = csvLanguage(header.fields.map(columnKey), options);
  const { fields } = language.csv;
  // Columnas que se usan: las de texto, categoria y revisar (comunes) y los campos del idioma
  const known = [...TEXT_KEYS.map((key) => names[key]), 'categoria', 'revisar', ...fields.map((f) => f.column)];
  const columnIndex = {};
  const ignoredColumns = [];
  header.fields.forEach((name, index) => {
    const key = columnKey(name);
    if (known.includes(key)) {
      if (!(key in columnIndex)) columnIndex[key] = index;
    } else if (name.trim() !== '') {
      ignoredColumns.push(name.trim());
    }
  });

  const missing = [names.term, names.meaning].filter((column) => !(column in columnIndex));
  if (missing.length > 0) return fatal(`Faltan las columnas: ${missing.join(', ')}.`);

  const rows = [];
  for (const record of dataRecords) {
    if (record.fields.every((field) => field.trim() === '')) continue; // fila vacía
    const cell = (column) => (column in columnIndex ? unguardCell(record.fields[columnIndex[column]] ?? '') : '');
    const input = { lang: language.code, fields: {} };
    for (const key of TEXT_KEYS) input[key] = cell(names[key]);
    input.category = cell('categoria');
    const problems = [];
    for (const field of fields) {
      const parsed = field.parse(cell(field.column));
      input.fields[field.key] = parsed.value;
      if (parsed.problem) problems.push(parsed.problem);
    }
    const review = parseReview(cell('revisar'));
    input.needsReview = review.needsReview;
    if (review.problem) problems.push(review.problem);
    rows.push({ row: record.line, input, problems });
  }

  if (rows.length === 0) return fatal('El archivo no tiene palabras.');
  return { fatal: null, rows, ignoredColumns, lang: language.code };
}

// Clasifica las filas leídas en nuevas, duplicadas (ya en la lista) e inválidas.
// Las duplicadas se buscan solo entre las palabras del mismo idioma.
export function planImport(rows, existingWords, language) {
  const keyOf = (w) => language.duplicateKey(w.term, w.fields);
  const existingByKey = new Map(wordsOfLang(existingWords, language.code).map((w) => [keyOf(w), w]));
  const order = [...FIELD_ORDER, ...language.fieldKeys, 'lang'];
  const firstRowByKey = new Map();
  const plan = { newWords: [], duplicates: [], invalid: [] };

  for (const { row, input, problems = [] } of rows) {
    const { errors, word } = validateWord(input, { language });
    const reasons = [...order.filter((f) => errors[f]).map((f) => errors[f]), ...problems];
    if (reasons.length > 0) {
      plan.invalid.push({ row, reasons });
      continue;
    }

    const key = keyOf(word);
    if (firstRowByKey.has(key)) {
      plan.invalid.push({ row, reasons: [`Repite la fila ${firstRowByKey.get(key)}.`] });
      continue;
    }
    firstRowByKey.set(key, row);

    const existing = existingByKey.get(key);
    if (existing) plan.duplicates.push({ row, word, existingId: existing.id });
    else plan.newWords.push({ row, word });
  }
  return plan;
}
