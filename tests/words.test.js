import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeText, validateWord, searchKey, sortWords, filterWords, categoriesOf, fromLegacyWord, wordsOfLang,
} from '../js/lib/words.js';
import { french, duplicateKey, lemmaOf } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';
import { german } from '../js/lang/de.js';
import { fake } from './helpers/fake-language.js';

// Entrada en el esquema 3; «gender» se pasa aparte y va a fields
const base = { lang: 'fr', term: 'la maison', meaning: 'la casa', exampleTerm: '', exampleMeaning: '', category: '' };
const entry = ({ gender = 'f', ...rest } = {}) => ({ ...base, ...rest, fields: { gender } });
const check = (input, existingWords = [], ownId = null) => validateWord(entry(input), { language: french, existingWords, ownId });
const errorsOf = (input, existing, ownId) => check(input, existing, ownId).errors;

test('normalizeText recorta, junta espacios y usa NFC', () => {
  assert.equal(normalizeText('  la   maison \n'), 'la maison');
  assert.equal(normalizeText(undefined), '');
  assert.equal(normalizeText('été'), 'été'); // é descompuesta → compuesta
});

test('una palabra correcta es válida y sale normalizada', () => {
  const result = check({ term: ' la  maison ', needsReview: 1 });
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.word, {
    term: 'la maison', meaning: 'la casa', exampleTerm: '', exampleMeaning: '', category: '', fields: { gender: 'f' },
    needsReview: true, lang: 'fr', lemma: 'maison',
  });
});

test('francés y español son obligatorios (también si solo hay espacios)', () => {
  assert.equal(errorsOf({ term: '' }).term, 'Escribe la palabra en francés.');
  assert.equal(errorsOf({ term: '   ', gender: null }).term, 'Escribe la palabra en francés.');
  assert.equal(errorsOf({ meaning: ' ' }).meaning, 'Escribe la traducción al español.');
});

test('máximo 200 caracteres por campo', () => {
  const ok = 'la ' + 'a'.repeat(197);
  assert.equal(errorsOf({ term: ok }).term, undefined);
  assert.equal(errorsOf({ term: ok + 'a' }).term, 'Máximo 200 caracteres.');
  assert.equal(errorsOf({ category: 'c'.repeat(201) }).category, 'Máximo 200 caracteres.');
});

test('si hay una frase de ejemplo, la otra es obligatoria', () => {
  assert.equal(errorsOf({ exampleTerm: 'La maison est grande.' }).exampleMeaning, 'Falta la traducción del ejemplo.');
  assert.equal(errorsOf({ exampleMeaning: 'La casa es grande.' }).exampleTerm, 'Falta el ejemplo en francés.');
  assert.deepEqual(errorsOf({ exampleTerm: 'La maison est grande.', exampleMeaning: 'La casa es grande.' }), {});
});

test('el género solo puede ser m, f o vacío', () => {
  assert.equal(check({ gender: '' }).word.fields.gender, null);
  assert.equal(errorsOf({ gender: 'x' }).gender, 'El género debe ser masculino, femenino o sin género.');
});

test('con género, el francés debe llevar artículo', () => {
  assert.equal(errorsOf({ term: 'maison' }).term, "Con género, escribe el artículo: le, la, l', les, un, une o des.");
  assert.equal(errorsOf({ term: 'être', gender: null }).term, undefined);
});

test('el artículo debe coincidir con el género', () => {
  assert.equal(errorsOf({ term: 'la chat', gender: 'm' }).gender, '«la» es femenino: cambia el género o el artículo.');
  assert.equal(errorsOf({ term: 'une chat', gender: 'm' }).gender, '«une» es femenino: cambia el género o el artículo.');
  assert.equal(errorsOf({ term: 'le maison', gender: 'f' }).gender, '«le» es masculino: cambia el género o el artículo.');
  assert.equal(errorsOf({ term: 'Le Chat', gender: 'm' }).gender, undefined);
});

test("l', l’, les y des valen con cualquier género", () => {
  for (const term of ["l'eau", 'l’eau', 'les enfants', 'des pommes']) {
    assert.deepEqual(errorsOf({ term, gender: 'f' }), {}, term);
    assert.deepEqual(errorsOf({ term, gender: 'm' }), {}, term);
  }
});

test('duplicateKey ignora mayúsculas, espacios y el tipo de apóstrofo, pero no los acentos', () => {
  assert.equal(duplicateKey('  La   Maison '), duplicateKey('la maison'));
  assert.equal(duplicateKey('l’eau'), duplicateKey("l'eau"));
  assert.notEqual(duplicateKey('a'), duplicateKey('à'));
});

test('no deja guardar una palabra que ya está en la lista', () => {
  const existing = [{ id: 'w1', ...entry() }];
  assert.equal(errorsOf({ term: 'La  Maison' }, existing).term, '«La Maison» ya está en tu lista.');
});

test('editar una palabra cambiando solo mayúsculas no la marca como duplicada de sí misma', () => {
  const existing = [{ id: 'w1', ...entry({ term: 'Le chat', gender: 'm' }) }];
  assert.deepEqual(errorsOf({ term: 'le chat', gender: 'm' }, existing, 'w1'), {});
});

test('searchKey quita acentos, mayúsculas y unifica el apóstrofo', () => {
  assert.equal(searchKey('Être'), 'etre');
  assert.equal(searchKey('Français'), 'francais');
  assert.equal(searchKey('L’Œuf'), "l'œuf");
});

const word = (id, term, meaning, category, gender) => ({ id, lang: 'fr', term, meaning, category, fields: { gender } });
const words = [
  word('1', 'être', 'ser, estar', 'Verbos', null),
  word('2', 'la fenêtre', 'la ventana', 'Casa', 'f'),
  word('3', 'la tête', 'la cabeza', '', 'f'),
  word('4', 'le pain', 'el pan', 'Comida', 'm'),
  word('5', "l'eau", 'el agua', 'Comida', 'f'),
  word('6', 'la maison', 'la casa', 'Casa', 'f'),
];
const terms = (list) => list.map((w) => w.term);

test('la búsqueda ignora acentos y busca también en español', () => {
  assert.deepEqual(terms(filterWords(words, { query: 'etre' }, french)), ['être', 'la fenêtre']);
  assert.deepEqual(terms(filterWords(words, { query: 'tete' }, french)), ['la tête']);
  assert.deepEqual(terms(filterWords(words, { query: 'CASA' }, french)), ['la maison']);
  assert.equal(filterWords(words, { query: '   ' }, french).length, words.length);
});

test('la búsqueda usa el gancho normalizeQuery del idioma si lo tiene', () => {
  // Sin gancho (francés), «ni3» no coincide con ninguna palabra
  assert.deepEqual(terms(filterWords(words, { query: 'ni3' }, french)), []);
  assert.deepEqual(terms(filterWords(words, { query: 'pain' }, french)), ['le pain']);
  // Con gancho, la consulta se transforma antes de buscar
  const withHook = { ...french, normalizeQuery: (text) => text.replace('3', '') };
  assert.deepEqual(terms(filterWords(words, { query: 'pain3' }, withHook)), ['le pain']);
  assert.deepEqual(terms(filterWords(words, { query: 'pain3' }, french)), []);
});

test('filtra por categoría (incluida sin categoría) y por género', () => {
  assert.deepEqual(terms(filterWords(words, { category: 'Comida' }, french)), ["l'eau", 'le pain']);
  assert.deepEqual(terms(filterWords(words, { category: '' }, french)), ['la tête']);
  assert.deepEqual(terms(filterWords(words, { gender: 'm' }, french)), ['le pain']);
  assert.deepEqual(terms(filterWords(words, { gender: 'none' }, french)), ['être']);
  assert.deepEqual(terms(filterWords(words, { gender: 'f', category: 'Casa' }, french)), ['la fenêtre', 'la maison']);
});

test('el filtro de género mira fields.gender', () => {
  const list = [{ ...word('a', 'le chat', 'el gato', '', 'm') }, { ...word('b', 'la mer', 'el mar', '', 'f'), gender: 'm' }];
  assert.deepEqual(terms(filterWords(list, { gender: 'm' }, french)), ['le chat']);
  assert.deepEqual(terms(filterWords(list, { gender: 'f' }, french)), ['la mer']);
});

test('ordena alfabéticamente en francés ignorando el artículo', () => {
  assert.deepEqual(terms(sortWords(words, french)), ["l'eau", 'être', 'la fenêtre', 'la maison', 'le pain', 'la tête']);
});

test('categoriesOf devuelve las categorías únicas y ordenadas, sin la vacía', () => {
  assert.deepEqual(categoriesOf(words, french), ['Casa', 'Comida', 'Verbos']);
});

test('filtra 1.000 palabras en menos de 50 ms', () => {
  const many = Array.from({ length: 1000 }, (_, i) => word(String(i), `le mot${i} é`, `palabra ${i}`, `c${i % 10}`, 'm'));
  filterWords(many, { query: 'mot' }, french); // primera vez: calienta el motor
  const start = performance.now();
  const result = filterWords(many, { query: 'MOT9', category: 'c9' }, french);
  assert.ok(performance.now() - start < 50, 'demasiado lento');
  assert.ok(result.length > 0);
});

// --- Mejora B de la auditoría: la palabra francesa se guarda con el apóstrofo recto y sin espacios a su lado ---
const saved = (term, extra = {}) => check({ gender: null, term, ...extra }).word;

test('al guardar, el apóstrofo de la palabra se unifica y pierde los espacios', () => {
  for (const term of ['l’ami', "l' ami", 'l ’ami', 'l ʼ ami', 'l‘ami']) {
    assert.equal(saved(term).term, "l'ami", term);
  }
  assert.equal(saved('L’Ami').term, "L'Ami"); // no cambia las mayúsculas
});

test('las palabras sin apóstrofo o con apóstrofo interno no cambian', () => {
  for (const term of ["aujourd'hui", "s'il vous plaît", 'la maison', 'bonjour']) assert.equal(saved(term).term, term);
});

test('el ejemplo en francés no se normaliza (puede tener comillas)', () => {
  assert.equal(saved('le chat', { exampleTerm: "Il dit 'oui'.", exampleMeaning: 'Dice «sí».' }).exampleTerm, "Il dit 'oui'.");
  assert.equal(saved('le chat', { exampleTerm: 'L’œuf est là.', exampleMeaning: 'El huevo está ahí.' }).exampleTerm, 'L’œuf est là.');
});

test("duplicateKey trata «l' ami», «l'ami» y «l’ami» como la misma palabra", () => {
  assert.equal(duplicateKey("l' ami"), duplicateKey("l'ami"));
  assert.equal(duplicateKey('l ’ami'), duplicateKey('l’ami'));
});

test('guardar «l\' ami» con una «l’ami» ya guardada avisa; editar esa misma no', () => {
  const existing = [{ id: 'w1', lang: 'fr', term: 'l’ami' }];
  assert.match(errorsOf({ term: "l' ami", gender: null }, existing).term, /ya está en tu lista/);
  assert.deepEqual(errorsOf({ term: "l' ami", gender: null }, existing, 'w1'), {});
});

// --- Etapa 10: idioma y forma base (lemma) de cada palabra ---
test('lemmaOf quita un artículo solo si la palabra tiene género', () => {
  assert.equal(lemmaOf('la maison', 'f'), 'maison');
  assert.equal(lemmaOf('L’école', 'f'), 'école');
  assert.equal(lemmaOf("l' école", 'f'), 'école');
  assert.equal(lemmaOf('les vacances', 'f'), 'vacances');
  assert.equal(lemmaOf('Le Chat', 'm'), 'chat');
  assert.equal(lemmaOf('un livre', 'm'), 'livre');
  assert.equal(lemmaOf('une pomme', 'f'), 'pomme');
  assert.equal(lemmaOf('des pommes', 'f'), 'pommes');
  assert.equal(lemmaOf('la la', 'f'), 'la', 'quita un solo artículo');
});

test('lemmaOf deja enteras las palabras y expresiones sin género, en minúsculas', () => {
  assert.equal(lemmaOf('un peu', null), 'un peu');
  assert.equal(lemmaOf('la plupart', null), 'la plupart');
  assert.equal(lemmaOf('des fois', null), 'des fois');
  assert.equal(lemmaOf("s'appeler", null), "s'appeler");
  assert.equal(lemmaOf('S’appeler', null), "s'appeler");
  assert.equal(lemmaOf('Manger', null), 'manger');
});

test('lemmaOf usa NFC, junta espacios de más y acepta texto vacío', () => {
  assert.equal(lemmaOf('L’école'.normalize('NFD'), 'f'), 'école');
  assert.equal(lemmaOf('  la   maison  ', 'f'), 'maison');
  assert.equal(lemmaOf('  un   peu ', null), 'un peu');
  assert.equal(lemmaOf('', null), '');
  assert.equal(lemmaOf('   ', 'f'), '');
  assert.equal(lemmaOf(undefined, null), '');
});

test('validateWord agrega el idioma y la forma base', () => {
  const { word } = check({ term: ' L’école ' });
  assert.equal(word.lang, 'fr');
  assert.equal(word.lemma, 'école');
  assert.equal(check({ term: 'manger', gender: null, lang: 'fr' }).word.lemma, 'manger');
});

test('validateWord rechaza un idioma distinto del francés', () => {
  assert.equal(errorsOf({ lang: 'en' }).lang, 'Idioma no admitido.');
  assert.equal(errorsOf({ lang: 'fr' }).lang, undefined);
  assert.equal(check({ lang: 'en' }).ok, false);
});

test('el formulario sigue permitiendo «le livre» y «la livre»', () => {
  const existing = [{ id: 'w1', ...check({ term: 'le livre', gender: 'm' }).word }];
  assert.deepEqual(errorsOf({ term: 'la livre', gender: 'f' }, existing), {});
});

test('fromLegacyWord pasa una palabra v1/v2 al esquema 3 sin tocar nada más', () => {
  const old = {
    id: 'w1', fr: 'L’école', es: 'la escuela', exampleFr: '', exampleEs: '', category: 'Casa', gender: 'f',
    needsReview: false, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z',
  };
  const copy = structuredClone(old);
  assert.deepEqual(fromLegacyWord(old), {
    id: 'w1', lang: 'fr', term: 'L’école', meaning: 'la escuela', exampleTerm: '', exampleMeaning: '', category: 'Casa',
    needsReview: false, fields: { gender: 'f' }, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-02T10:00:00.000Z',
  });
  assert.deepEqual(old, copy, 'no cambia la palabra original');
  const peu = fromLegacyWord({ id: 'w2', fr: 'un peu', gender: null });
  assert.equal(french.lemmaOf(peu.term, peu.fields), 'un peu');
});

// --- Etapa 18: palabras en el esquema 3 ---
test('fromLegacyWord: los campos ausentes pasan a vacío, false y null (foco 2)', () => {
  assert.deepEqual(fromLegacyWord({ id: 'a', fr: 'le chat', es: 'el gato', gender: 'm', createdAt: 't', updatedAt: 't' }), {
    id: 'a', lang: 'fr', term: 'le chat', meaning: 'el gato', exampleTerm: '', exampleMeaning: '', category: '',
    needsReview: false, fields: { gender: 'm' }, createdAt: 't', updatedAt: 't',
  });
  const noGender = fromLegacyWord({ id: 'b', fr: 'bonjour', es: 'hola', gender: undefined, lang: 'fr', lemma: 'bonjour' });
  assert.equal(noGender.fields.gender, null);
  assert.equal(noGender.lemma, 'bonjour', 'conserva el lemma de una v2');
  assert.equal(validateWord(noGender, { language: french }).ok, true, 'no queda inválida');
});

test('fromLegacyWord conserva el idioma que traiga la palabra', () => {
  assert.equal(fromLegacyWord({ fr: 'cat', es: 'gato', lang: 'en' }).lang, 'en');
});

test('fromLegacyWord deja igual una palabra que ya está en el esquema 3', () => {
  const current = {
    id: 'w1', lang: 'fr', term: 'le chat', meaning: 'el gato', exampleTerm: 'Le chat dort.', exampleMeaning: 'El gato duerme.',
    category: 'Animales', needsReview: true, lemma: 'chat', fields: { gender: 'm' }, createdAt: 'c', updatedAt: 'u',
  };
  const copy = structuredClone(current);
  assert.deepEqual(fromLegacyWord(current), copy);
  assert.deepEqual(current, copy, 'no cambia la palabra original');
  const bare = fromLegacyWord({ id: 'w2', lang: 'fr', term: 'bonjour', meaning: 'hola', fields: { gender: null } });
  assert.equal(bare.term, 'bonjour');
  assert.equal(bare.meaning, 'hola');
  assert.deepEqual(bare.fields, { gender: null });
});

test('fromLegacyWord no deja claves del formato viejo', () => {
  const converted = fromLegacyWord({ id: 'w1', fr: 'le chat', es: 'el gato', exampleFr: '', exampleEs: '', gender: 'm' });
  for (const key of ['fr', 'es', 'exampleFr', 'exampleEs', 'gender']) assert.equal(key in converted, false, key);
});

// Antes comprobaba toLegacyWord(fromLegacyWord(old)) === old; toLegacyWord ya no existe (la copia v7 guarda
// el esquema 3). Se mantiene lo que protegía: fromLegacyWord no pierde ningún dato de la palabra v2.
test('fromLegacyWord no pierde ningún dato de una palabra v2 completa', () => {
  const old = {
    id: 'w1', fr: "l'école", es: 'la escuela', exampleFr: 'Je vais à l’école.', exampleEs: 'Voy a la escuela.',
    category: 'Casa', gender: 'f', needsReview: true, lang: 'fr', lemma: 'école', createdAt: 'c', updatedAt: 'u',
  };
  const converted = fromLegacyWord(old);
  assert.deepEqual(converted, {
    id: 'w1', term: "l'école", meaning: 'la escuela', exampleTerm: 'Je vais à l’école.', exampleMeaning: 'Voy a la escuela.',
    category: 'Casa', fields: { gender: 'f' }, needsReview: true, lang: 'fr', lemma: 'école', createdAt: 'c', updatedAt: 'u',
  });
  // Mismo número de datos: cada campo viejo tiene exactamente uno nuevo
  assert.equal(Object.keys(converted).length, Object.keys(old).length);
});

test('con language null, validateWord da errors.lang', () => {
  const result = validateWord({ ...base, lang: 'zz', fields: {} }, { language: null });
  assert.equal(result.ok, false);
  assert.equal(result.errors.lang, 'Idioma no admitido.');
});

test('los textos que nombran el idioma usan su nombre', () => {
  const { errors } = validateWord({ lang: 'xx', term: '', meaning: 'algo', exampleMeaning: 'Una frase.' }, { language: fake });
  assert.equal(errors.term, 'Escribe la palabra en prueba.');
  assert.equal(errors.exampleTerm, 'Falta el ejemplo en prueba.');
});

test('las duplicadas se buscan solo en el mismo idioma', () => {
  const existing = [{ id: 'w1', ...entry({ term: 'le chat', gender: 'm' }) }];
  const other = validateWord({ lang: 'xx', term: 'le chat', meaning: 'el gato' }, { language: fake, existingWords: existing });
  assert.equal(other.ok, true);
  assert.equal(other.word.lemma, 'le chat');
  assert.deepEqual(other.word.fields, {});
  const again = [...existing, { id: 'w2', ...other.word }];
  const repeated = validateWord({ lang: 'xx', term: 'Le Chat', meaning: 'el gato' }, { language: fake, existingWords: again });
  assert.equal(repeated.errors.term, '«Le Chat» ya está en tu lista.');
});

test('validateWord contra 5000 palabras existentes da el resultado correcto', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ id: `w${i}`, ...entry({ term: `le mot${i}`, gender: 'm' }) }));
  const start = performance.now();
  assert.equal(errorsOf({ term: 'le mot4999', gender: 'm' }, many).term, '«le mot4999» ya está en tu lista.');
  assert.deepEqual(errorsOf({ term: 'le mot5000', gender: 'm' }, many), {});
  assert.deepEqual(errorsOf({ term: 'le mot4999', gender: 'm' }, many, 'w4999'), {});
  assert.ok(performance.now() - start < 500, 'demasiado lento');
});

test('wordsOfLang deja solo las palabras de ese idioma', () => {
  const list = [{ id: '1', lang: 'fr' }, { id: '2', lang: 'xx' }, { id: '3', lang: 'fr' }];
  assert.deepEqual(wordsOfLang(list, 'fr').map((w) => w.id), ['1', '3']);
  assert.deepEqual(wordsOfLang(list, 'zz'), []);
  assert.deepEqual(wordsOfLang([], 'fr'), []);
});

test('validateFields recibe el ejemplo limpio como tercer dato', () => {
  const calls = [];
  const spy = { ...fake, validateFields: (...args) => { calls.push(args); return {}; } };
  validateWord({ lang: 'xx', term: 'algo', meaning: 'algo', exampleTerm: '  Una   frase. ', exampleMeaning: 'Una frase.' }, { language: spy });
  assert.deepEqual(calls, [['algo', {}, { exampleTerm: 'Una frase.' }]]);
});

test('normalizeExample, si el idioma lo tiene, limpia el ejemplo', () => {
  const calls = [];
  const spy = { ...fake, normalizeExample: (text) => { calls.push(text); return 'limpio'; } };
  const { word } = validateWord({ lang: 'xx', term: 'algo', meaning: 'algo', exampleTerm: ' a  b ', exampleMeaning: 'x' }, { language: spy });
  assert.deepEqual(calls, [' a  b ']);
  assert.equal(word.exampleTerm, 'limpio');
  // Sin el gancho, la limpieza común de siempre
  assert.equal(validateWord({ lang: 'xx', term: 'algo', meaning: 'algo', exampleTerm: ' a  b ', exampleMeaning: 'x' }, { language: fake }).word.exampleTerm, 'a b');
});

test('sortWords pasa los campos a sortKey', () => {
  const byField = { ...fake, sortKey: (term, fields) => fields.key };
  const list = [{ term: 'a', fields: { key: 'b' } }, { term: 'b', fields: { key: 'a' } }];
  assert.deepEqual(sortWords(list, byField).map((w) => w.term), ['b', 'a']);
});

test('francés, italiano y alemán validan y ordenan igual que antes', () => {
  const fr = validateWord({ lang: 'fr', term: ' Le  Chat ', meaning: 'el gato', fields: { gender: 'm' } }, { language: french });
  assert.deepEqual(fr.errors, {});
  assert.equal(fr.word.term, 'Le Chat');
  const it = validateWord({ lang: 'it', term: "l' amico", meaning: 'el amigo', fields: { gender: 'm' } }, { language: italian });
  assert.deepEqual(it.errors, {});
  assert.equal(it.word.term, "l'amico");
  const de = validateWord({ lang: 'de', term: 'der hund', meaning: 'el perro', fields: { gender: 'm', plural: null } }, { language: german });
  assert.deepEqual(de.errors, { term: 'En alemán los sustantivos van con mayúscula: der Hund.' });
  for (const [language, terms, expected] of [
    [french, ['le pain', "l'eau", 'la maison'], ["l'eau", 'la maison', 'le pain']],
    [italian, ['il pane', "l'acqua", 'la casa'], ["l'acqua", 'la casa', 'il pane']],
    [german, ['das Auto', 'der Hund', 'die Bank'], ['das Auto', 'die Bank', 'der Hund']],
  ]) {
    assert.equal(language.sortKey.length, 1, language.code);
    const list = terms.map((term) => ({ term, fields: { gender: null } }));
    assert.deepEqual(sortWords(list, language).map((w) => w.term), expected, language.code);
  }
});
