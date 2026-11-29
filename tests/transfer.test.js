import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_IMPORT_BYTES, exportJson, exportCsv, exportFileName, readImport, planImport,
} from '../js/lib/transfer.js';
import { sortWords } from '../js/lib/words.js';
import { french } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';
import { german } from '../js/lang/de.js';
import { chinese } from '../js/lang/zh.js';
import { fake, registryWith } from './helpers/fake-language.js';

// La app con solo francés, como hoy
const FR = { activeLang: 'fr', languages: registryWith(french) };

// Palabra en memoria (esquema 3) y palabra como va dentro de un archivo (fr, es, …)
const word = (term, meaning, { gender = null, ...extra } = {}) => ({
  lang: 'fr', term, meaning, exampleTerm: '', exampleMeaning: '', category: '', needsReview: false, fields: { gender }, ...extra,
});
const legacy = (fr, es, extra = {}) => ({
  fr, es, exampleFr: '', exampleEs: '', category: '', gender: null, needsReview: false, ...extra,
});
// Lo que planImport devuelve de una palabra: la misma, con lemma calculado
const withLemma = (w) => ({ ...w, lemma: french.lemmaOf(w.term, w.fields) });
const csv = (...lines) => lines.join('\r\n') + '\r\n';
const fatalOf = (text, name = 'v.csv') => readImport(text, name, FR).fatal;

test('constantes del formato', () => {
  // Columnas del CSV en francés (trim quita también el BOM)
  assert.deepEqual(exportCsv([], french).trim().split(','),
    ['frances', 'espanol', 'ejemplo_frances', 'ejemplo_espanol', 'categoria', 'genero', 'revisar']);
  assert.equal(MAX_IMPORT_BYTES, 2 * 1024 * 1024);
});

test('nombre del archivo exportado con la fecha local', () => {
  assert.equal(exportFileName('csv', new Date(2026, 10, 23, 23, 59)), 'vocabulario-2026-11-23.csv');
  assert.equal(exportFileName('json', new Date(2026, 0, 5)), 'vocabulario-2026-01-05.json');
});

test('rechaza archivos que no son .json ni .csv', () => {
  assert.equal(fatalOf('frances,espanol\n', 'lista.txt'), 'Solo se pueden importar archivos .json o .csv.');
});

test('rechaza un archivo vacío o con solo espacios', () => {
  assert.equal(fatalOf(''), 'El archivo está vacío.');
  assert.equal(fatalOf('\uFEFF  \r\n '), 'El archivo está vacío.');
  assert.equal(fatalOf('', 'v.json'), 'El archivo está vacío.');
});

test('rechaza un CSV con solo la cabecera o solo filas vacías', () => {
  assert.equal(fatalOf(csv('frances,espanol')), 'El archivo no tiene palabras.');
  assert.equal(fatalOf(csv('frances,espanol', ',', '')), 'El archivo no tiene palabras.');
});

test('rechaza un CSV sin las columnas obligatorias y dice cuáles faltan', () => {
  // «palabra» ya es una columna genérica (Etapa 18): aquí se usa otra que la app no conoce
  assert.equal(fatalOf(csv('mot,traduccion', 'chat,gato')), 'Faltan las columnas: frances, espanol.');
  assert.equal(fatalOf(csv('frances', 'le chat')), 'Faltan las columnas: espanol.');
});

test('con la columna genérica palabra, falta significado', () => {
  assert.equal(fatalOf(csv('palabra,traduccion', 'chat,gato')), 'Faltan las columnas: significado.');
});

test('sin columna de palabra, el mensaje nombra las columnas del idioma activo', () => {
  const options = { activeLang: 'xx', languages: registryWith(french, fake) };
  assert.equal(readImport(csv('mot,traduccion', 'chat,gato'), 'v.csv', options).fatal, 'Faltan las columnas: palabra_xx, espanol.');
});

test('rechaza un archivo que no está en UTF-8', () => {
  assert.equal(fatalOf(csv('frances,espanol', 'le caf\uFFFD,el caf\uFFFD')),
    'El archivo no está en UTF-8. Guárdalo como «CSV UTF-8» y vuelve a intentarlo.');
});

test('rechaza comillas sin cerrar con su línea', () => {
  assert.equal(fatalOf(csv('frances,espanol', 'le chat,el gato', '"sin cerrar,x')), 'Hay unas comillas sin cerrar en la línea 3.');
});

test('rechaza JSON roto o de otro formato', () => {
  assert.equal(fatalOf('{ "words": [', 'v.json'), 'El archivo JSON no se puede leer.');
  assert.equal(fatalOf('{"format":"otra-app","words":[]}', 'v.json'), 'Este JSON no es una exportación de la app.');
  assert.equal(fatalOf('[1,2]', 'v.json'), 'Este JSON no es una exportación de la app.');
  assert.equal(fatalOf('{"format":"app-frances-vocabulario","version":1,"words":[]}', 'v.json'), 'El archivo no tiene palabras.');
});

test('acepta cabeceras con acentos, mayúsculas y en otro orden, e informa las desconocidas', () => {
  const result = readImport(csv('ESPAÑOL,Francés,Notas', 'el gato,le chat,x'), 'v.csv', FR);
  assert.equal(result.fatal, null);
  assert.deepEqual(result.ignoredColumns, ['Notas']);
  assert.equal(result.lang, 'fr');
  assert.equal(result.rows[0].input.term, 'le chat');
  assert.equal(result.rows[0].input.meaning, 'el gato');
  assert.equal(result.rows[0].row, 2);
});

test('importa un CSV de Excel en español (punto y coma, BOM, comillas)', () => {
  const text = '\uFEFFfrances;espanol;genero\r\n"le chat, noir";el gato negro;m\r\n';
  const plan = planImport(readImport(text, 'excel.csv', FR).rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => n.word.term), ['le chat, noir']);
  assert.equal(plan.newWords[0].word.fields.gender, 'm');
});

test('genero acepta m, f, masculino y femenino; otro valor es un error de la fila', () => {
  const text = csv('frances,espanol,genero', 'le chat,el gato,Masculino', 'la maison,la casa,F', 'le pain,el pan,x');
  const plan = planImport(readImport(text, 'v.csv', FR).rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => n.word.fields.gender), ['m', 'f']);
  assert.deepEqual(plan.invalid, [{ row: 4, reasons: ['El género debe ser m, f o estar vacío.'] }]);
});

test('revisar acepta sí/no y similares; otro valor es un error de la fila', () => {
  const text = csv('frances,espanol,revisar', 'être,ser,sí', 'avoir,tener,0', 'aller,ir,quizá');
  const plan = planImport(readImport(text, 'v.csv', FR).rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => n.word.needsReview), [true, false]);
  assert.deepEqual(plan.invalid, [{ row: 4, reasons: ['La columna revisar debe ser sí, no o estar vacía.'] }]);
});

test('las filas inválidas llevan su número y todos sus motivos', () => {
  const text = csv('frances,espanol,ejemplo_frances,genero', ',el gato,,', 'maison,la casa,Une phrase.,f');
  const plan = planImport(readImport(text, 'v.csv', FR).rows, [], french);
  assert.deepEqual(plan.invalid, [
    { row: 2, reasons: ['Escribe la palabra en francés.'] },
    { row: 3, reasons: ["Con género, escribe el artículo: le, la, l', les, un, une o des.", 'Falta la traducción del ejemplo.'] },
  ]);
});

test('separa las duplicadas de la lista y las repetidas dentro del archivo', () => {
  const existing = [{ id: 'w1', ...word('le chat', 'el gato', { gender: 'm' }) }];
  const text = csv('frances,espanol', 'Le Chat,el gato', 'la maison,la casa', 'la  maison,la casa otra vez');
  const plan = planImport(readImport(text, 'v.csv', FR).rows, existing, french);
  assert.deepEqual(plan.duplicates.map((d) => [d.row, d.existingId]), [[2, 'w1']]);
  assert.deepEqual(plan.newWords.map((n) => n.row), [3]);
  assert.deepEqual(plan.invalid, [{ row: 4, reasons: ['Repite la fila 3.'] }]);
});

test('en JSON la fila es la posición de la palabra', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 1, words: [legacy('être', 'ser'), { fr: '' }] });
  const plan = planImport(readImport(text, 'v.json', FR).rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => n.row), [1]);
  assert.equal(plan.invalid[0].row, 2);
});

test('exportCsv neutraliza celdas que una hoja de cálculo tomaría por fórmulas', () => {
  const text = exportCsv([word('être', 'ser', { category: '=SUMA(1)', exampleTerm: '+33 1 23', exampleMeaning: '@a' })], french);
  assert.ok(text.includes("'=SUMA(1)"));
  assert.ok(text.includes("'+33 1 23"));
  assert.ok(text.includes("'@a"));
  assert.ok(text.startsWith('\uFEFFfrances,espanol,ejemplo_frances,ejemplo_espanol,categoria,genero,revisar\r\n'));
});

// 1.000 palabras con todos los caracteres delicados
function manyWords() {
  return Array.from({ length: 1000 }, (_, i) => word(`le mot ${i} «ç» œ`, `palabra "${i}", con ; y ñ`, {
    exampleTerm: `L’œuf n°${i}, «très» bon.`,
    exampleMeaning: `El huevo ${i}; "muy" bueno.`,
    category: i % 7 === 0 ? '=SUMA(1)' : `Categoría ${i % 5}`,
    gender: 'm',
    needsReview: i % 3 === 0,
  }));
}

test('ida y vuelta en CSV de 1.000 palabras con caracteres especiales', () => {
  const words = manyWords();
  const plan = planImport(readImport(exportCsv(words, french), 'v.csv', FR).rows, [], french);
  assert.equal(plan.invalid.length, 0);
  // Al importar, cada palabra recibe lang y lemma (Etapa 10)
  assert.deepEqual(sortWords(plan.newWords.map((n) => n.word), french), sortWords(words.map(withLemma), french));
});

test('ida y vuelta en JSON de 1.000 palabras con caracteres especiales', () => {
  const words = manyWords();
  const text = exportJson(words, new Date('2026-11-23T10:00:00Z'), french);
  assert.equal(JSON.parse(text).format, 'app-frances-vocabulario');
  assert.equal(JSON.parse(text).exportedAt, '2026-11-23T10:00:00.000Z');
  const plan = planImport(readImport(text, 'v.json', FR).rows, [], french);
  // Al importar, cada palabra recibe lang y lemma (Etapa 10)
  assert.deepEqual(sortWords(plan.newWords.map((n) => n.word), french), sortWords(words.map(withLemma), french));
});

test('la exportación no incluye datos internos (id, fechas)', () => {
  const text = exportJson([{ id: 'x', createdAt: 'a', updatedAt: 'b', ...word('être', 'ser') }], new Date(), french);
  assert.deepEqual(Object.keys(JSON.parse(text).words[0]),
    ['term', 'meaning', 'exampleTerm', 'exampleMeaning', 'category', 'needsReview', 'fields', 'lemma']);
});

test('revisa una importación de 1.000 filas en menos de 1 segundo', () => {
  const text = exportCsv(manyWords(), french);
  const start = performance.now();
  const plan = planImport(readImport(text, 'v.csv', FR).rows, manyWords().slice(0, 500).map((w, i) => ({ id: `e${i}`, ...w })), french);
  assert.ok(performance.now() - start < 1000, 'demasiado lento');
  assert.equal(plan.duplicates.length, 500);
  assert.equal(plan.newWords.length, 500);
});

// --- Mejora B de la auditoría ---
test('importar «l’eau» sobre una lista con «l\'eau» la marca como ya existente', () => {
  const read = readImport(csv('frances,espanol', 'l’eau,el agua'), 'v.csv', FR);
  const plan = planImport(read.rows, [word("l'eau", 'el agua', { id: 'w1' })], french);
  assert.equal(plan.newWords.length, 0);
  assert.equal(plan.duplicates.length, 1);
});

// --- Etapa 10: versión 2 con lang y lemma ---

// Etapa 18: la versión 3 lleva el idioma una vez, en el archivo, y gender va en fields
test('exportJson escribe version 3 con lang y lemma', () => {
  const data = JSON.parse(exportJson([word("l'école", 'la escuela', { gender: 'f' })], new Date(), french));
  assert.equal(data.version, 3);
  assert.equal(data.lang, 'fr');
  assert.equal(data.words[0].lemma, 'école');
  assert.deepEqual(data.words[0].fields, { gender: 'f' });
});

test('readImport acepta las versiones 1 y 2 de JSON', () => {
  for (const version of [1, 2]) {
    const text = JSON.stringify({ format: 'app-frances-vocabulario', version, words: [legacy('être', 'ser')] });
    const plan = planImport(readImport(text, 'v.json', FR).rows, [], french);
    assert.equal(plan.invalid.length, 0, `v${version}`);
    assert.equal(plan.newWords[0].word.lang, 'fr');
    assert.equal(plan.newWords[0].word.lemma, 'être');
  }
});

test('un lemma guardado en el JSON no se cree: se recalcula', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 2, words: [legacy('la maison', 'la casa', { gender: 'f', lang: 'fr', lemma: 'otra' })] });
  const plan = planImport(readImport(text, 'v.json', FR).rows, [], french);
  assert.equal(plan.newWords[0].word.lemma, 'maison');
});

test('un JSON con idioma no admitido da una fila inválida', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 2, words: [legacy('cat', 'gato', { lang: 'en' })] });
  const plan = planImport(readImport(text, 'v.json', FR).rows, [], french);
  assert.equal(plan.newWords.length, 0);
  assert.deepEqual(plan.invalid, [{ row: 1, reasons: ['Idioma no admitido.'] }]);
});

test('planImport de un CSV calcula lemma', () => {
  const plan = planImport(readImport(csv('frances,espanol,genero', "l'ami,el amigo,m", 'bonjour,hola,'), 'v.csv', FR).rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => [n.word.lang, n.word.lemma]), [['fr', 'ami'], ['fr', 'bonjour']]);
});

// --- Etapa 18: importar y exportar por idioma ---

const FR_XX = { activeLang: 'xx', languages: registryWith(french, fake) };
const fakeWord = (term, meaning, extra = {}) => ({
  lang: 'xx', term, meaning, exampleTerm: '', exampleMeaning: '', category: '', needsReview: false, fields: {}, ...extra,
});

test('exportCsv en francés es idéntico byte a byte al de antes', () => {
  const text = exportCsv([
    word('la maison', 'la casa', { gender: 'f', category: 'Lugares', exampleTerm: 'La maison est grande.', exampleMeaning: 'La casa es grande.' }),
    word('être', 'ser, estar', { needsReview: true, category: '=1+1' }),
    word("l'ami", 'el amigo', { gender: 'm', exampleTerm: 'Il dit "bonjour".', exampleMeaning: 'Dice "hola".' }),
  ], french);
  assert.equal(text, '\uFEFFfrances,espanol,ejemplo_frances,ejemplo_espanol,categoria,genero,revisar\r\n'
    + 'l\'ami,el amigo,"Il dit ""bonjour"".","Dice ""hola"".",,m,\r\n'
    + 'être,"ser, estar",,,\'=1+1,,si\r\n'
    + 'la maison,la casa,La maison est grande.,La casa es grande.,Lugares,f,\r\n');
});

test('exportar solo lleva las palabras del idioma', () => {
  const words = [word('le chat', 'el gato', { gender: 'm' }), fakeWord('kat', 'gato')];
  assert.equal(exportCsv(words, french).trim().split('\r\n').length, 2);
  assert.deepEqual(JSON.parse(exportJson(words, new Date(), fake)).words.map((w) => w.term), ['kat']);
});

test('un CSV antiguo (frances, espanol) va a francés aunque el idioma activo sea otro', () => {
  const read = readImport(csv('frances,espanol,genero', 'le chat,el gato,m'), 'v.csv', FR_XX);
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'fr');
  const plan = planImport(read.rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => [n.word.lang, n.word.term, n.word.fields.gender]), [['fr', 'le chat', 'm']]);
});

test('un CSV con las columnas genéricas va al idioma activo', () => {
  const read = readImport(csv('palabra,significado,ejemplo,ejemplo_significado,categoria,revisar', 'kat,gato,Kat ok.,Gato bien.,Animales,si'), 'v.csv', FR_XX);
  assert.equal(read.lang, 'xx');
  assert.deepEqual(read.ignoredColumns, []);
  const plan = planImport(read.rows, [], fake);
  assert.deepEqual(plan.invalid, []);
  assert.deepEqual(plan.newWords[0].word, {
    term: 'kat', meaning: 'gato', exampleTerm: 'Kat ok.', exampleMeaning: 'Gato bien.', category: 'Animales',
    fields: {}, needsReview: true, lang: 'xx', lemma: 'kat',
  });
});

test('las columnas genéricas también leen los campos del idioma (genero en francés)', () => {
  const read = readImport(csv('palabra,significado,genero', 'la maison,la casa,f'), 'v.csv', FR);
  assert.equal(read.lang, 'fr');
  const plan = planImport(read.rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => [n.word.term, n.word.fields.gender, n.word.lemma]), [['la maison', 'f', 'maison']]);
});

test('con columnas del idioma y genéricas, mandan las del idioma y las genéricas se ignoran', () => {
  const read = readImport(csv('frances,espanol,palabra,significado', 'le chat,el gato,x,y'), 'v.csv', FR_XX);
  assert.equal(read.lang, 'fr');
  assert.deepEqual(read.ignoredColumns, ['palabra', 'significado']);
  assert.equal(read.rows[0].input.term, 'le chat');
  assert.equal(read.rows[0].input.meaning, 'el gato');
});

test('ida y vuelta en CSV de otro idioma: sus columnas dicen su idioma', () => {
  const words = [fakeWord('kat', 'gato', { category: 'Animales' }), fakeWord('hund', 'perro', { needsReview: true })];
  const text = exportCsv(words, fake);
  assert.ok(text.includes('palabra_xx,espanol,ejemplo_xx,ejemplo_espanol,categoria,revisar\r\n'));
  const read = readImport(text, 'v.csv', { activeLang: 'fr', languages: registryWith(french, fake) });
  assert.equal(read.lang, 'xx');
  const plan = planImport(read.rows, [], fake);
  assert.deepEqual(sortWords(plan.newWords.map((n) => n.word), fake), sortWords(words.map((w) => ({ ...w, lemma: w.term })), fake));
});

test('un JSON v3 de un idioma que la app no tiene falla con un mensaje claro', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 3, lang: 'xx', words: [{ term: 'kat', meaning: 'gato' }] });
  const read = readImport(text, 'v.json', FR);
  assert.equal(read.fatal, 'Este archivo es de un idioma que la app no tiene.');
  assert.deepEqual(read.rows, []);
  const noLang = JSON.stringify({ format: 'app-frances-vocabulario', version: 3, words: [{ term: 'kat', meaning: 'gato' }] });
  assert.equal(readImport(noLang, 'v.json', FR).fatal, 'Este archivo es de un idioma que la app no tiene.');
});

test('un JSON v2 va a francés aunque el idioma activo sea otro', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 2, words: [legacy('le chat', 'el gato', { gender: 'm' })] });
  const read = readImport(text, 'v.json', FR_XX);
  assert.equal(read.lang, 'fr');
  const plan = planImport(read.rows, [], french);
  assert.deepEqual(plan.newWords.map((n) => [n.word.lang, n.word.term, n.word.fields.gender]), [['fr', 'le chat', 'm']]);
});

test('ida y vuelta exportJson → readImport → planImport en otro idioma', () => {
  const words = [fakeWord('kat', 'gato', { exampleTerm: 'Kat ok.', exampleMeaning: 'Gato bien.' }), fakeWord('hund', 'perro')];
  const read = readImport(exportJson(words, new Date(), fake), 'v.json', FR_XX);
  assert.equal(read.lang, 'xx');
  const plan = planImport(read.rows, [], fake);
  assert.deepEqual(plan.invalid, []);
  assert.deepEqual(sortWords(plan.newWords.map((n) => n.word), fake), sortWords(words.map((w) => ({ ...w, lemma: w.term })), fake));
});

test('una palabra de un JSON v3 con otro lang no se reetiqueta: es inválida', () => {
  const text = JSON.stringify({ format: 'app-frances-vocabulario', version: 3, lang: 'fr', words: [{ term: 'kat', meaning: 'gato', lang: 'xx' }] });
  const read = readImport(text, 'v.json', FR_XX);
  assert.deepEqual(planImport(read.rows, [], french).invalid, [{ row: 1, reasons: ['Idioma no admitido.'] }]);
});

test('planImport no marca como duplicada una palabra igual de otro idioma', () => {
  const existing = [{ id: 'w1', ...fakeWord('le chat', 'el gato') }];
  const plan = planImport(readImport(csv('frances,espanol', 'le chat,el gato'), 'v.csv', FR_XX).rows, existing, french);
  assert.equal(plan.duplicates.length, 0);
  assert.equal(plan.newWords.length, 1);
});

test('un JSON con versión más nueva da fatal con el texto fijo', () => {
  const message = 'Este archivo es de una versión más nueva de la app. Actualízala y vuelve a intentarlo.';
  for (const version of [4, '3']) {
    const text = JSON.stringify({ format: 'app-frances-vocabulario', version, words: [legacy('être', 'ser')] });
    assert.equal(readImport(text, 'v.json', FR).fatal, message, `v${version}`);
  }
});

test('un CSV con frances e italiano va a fr e ignora las columnas italianas', () => {
  const FR_IT = { activeLang: 'it', languages: registryWith(french, italian) };
  const read = readImport(csv('frances,espanol,italiano,ejemplo_italiano', 'le chat,el gato,gatto,Il gatto.'), 'v.csv', FR_IT);
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'fr');
  assert.deepEqual(read.ignoredColumns, ['italiano', 'ejemplo_italiano']);
});

test('un CSV alemán con género y plural, con comas entre comillas, y su vuelta', () => {
  const ALL = { activeLang: 'fr', languages: registryWith(french, italian, german) };
  const text = csv('aleman,espanol,genero,plural', 'das Haus,la casa,n,die Häuser',
    '"die Straße",la calle,Femenino,"die Straßen, die Gassen"', 'das Auto,el auto,n,Autos');
  const read = readImport(text, 'v.csv', ALL);
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'de');
  assert.deepEqual(read.rows.map((r) => r.input.fields.gender), ['n', 'f', 'n']);
  assert.equal(read.rows[1].input.fields.plural, 'die Straßen, die Gassen');
  const plan = planImport(read.rows, [], german);
  assert.equal(plan.newWords.length, 2);
  assert.deepEqual(plan.invalid, [{ row: 4, reasons: ['El plural lleva «die» y mayúscula: die Häuser.'] }]);
  const back = readImport(exportCsv(plan.newWords.map((n) => n.word), german), 'v.csv', ALL);
  assert.deepEqual(back.rows.map((r) => r.input.fields), plan.newWords.map((n) => n.word.fields));
});

test('un CSV chino con pinyin en números y su vuelta', () => {
  const ALL = { activeLang: 'fr', languages: registryWith(french, italian, german, chinese) };
  const read = readImport(csv('chino,espanol,pinyin', '你好,hola,ni3 hao3', '谢谢,gracias,'), 'v.csv', ALL);
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'zh');
  const plan = planImport(read.rows, [], chinese);
  assert.equal(plan.newWords.length, 1);
  assert.equal(plan.newWords[0].word.lang, 'zh');
  assert.deepEqual(plan.newWords[0].word.fields, { pinyin: 'nǐ hǎo', examplePinyin: null });
  assert.deepEqual(plan.invalid, [{ row: 3, reasons: ['Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.'] }]);
  const exported = exportCsv(plan.newWords.map((n) => n.word), chinese);
  assert.deepEqual(exported.trim().split('\r\n')[0].split(','),
    ['chino', 'espanol', 'ejemplo_chino', 'ejemplo_espanol', 'categoria', 'pinyin', 'ejemplo_pinyin', 'revisar']);
  const back = readImport(exported, 'v.csv', ALL);
  assert.equal(back.lang, 'zh');
  const again = planImport(back.rows, [], chinese);
  assert.deepEqual(again.newWords.map((n) => n.word.fields), plan.newWords.map((n) => n.word.fields));
});
