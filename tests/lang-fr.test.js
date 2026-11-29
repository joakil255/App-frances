import { test } from 'node:test';
import assert from 'node:assert/strict';
import { french, normalizeFrenchWord, lemmaOf, duplicateKey } from '../js/lang/fr.js';

const errorsOf = (term, gender) => french.validateFields(term, { gender });

test('datos básicos del idioma', () => {
  assert.equal(french.code, 'fr');
  assert.equal(french.name, 'Francés');
  assert.equal(french.htmlLang, 'fr');
  assert.equal(french.voiceLang, 'fr-FR');
  assert.deepEqual(french.fieldKeys, ['gender']);
});

test('normalizeFrenchWord unifica el apóstrofo y quita espacios a su lado', () => {
  for (const fr of ['l’ami', "l' ami", 'l ’ami', 'l ʼ ami', 'l‘ami']) assert.equal(french.normalizeTerm(fr), "l'ami", fr);
  assert.equal(normalizeFrenchWord('L’Ami'), "L'Ami");
  for (const fr of ["aujourd'hui", "s'il vous plaît", 'la maison']) assert.equal(french.normalizeTerm(fr), fr);
});

test('cleanFields: vacío y ausente dan null; otro valor queda tal cual', () => {
  assert.deepEqual(french.cleanFields({ gender: '' }), { gender: null });
  assert.deepEqual(french.cleanFields({}), { gender: null });
  assert.deepEqual(french.cleanFields({ gender: undefined }), { gender: null });
  assert.deepEqual(french.cleanFields({ gender: 'm' }), { gender: 'm' });
  assert.deepEqual(french.cleanFields({ gender: 'x' }), { gender: 'x' });
});

test('el género solo puede ser m, f o vacío', () => {
  assert.equal(errorsOf('la maison', 'x').gender, 'El género debe ser masculino, femenino o sin género.');
  assert.deepEqual(errorsOf('être', null), {});
});

test('con género, el francés debe llevar artículo', () => {
  assert.equal(errorsOf('maison', 'f').term, "Con género, escribe el artículo: le, la, l', les, un, une o des.");
  assert.equal(french.validateFields('maison', { gender: 'f' }).term, "Con género, escribe el artículo: le, la, l', les, un, une o des.");
  assert.equal(errorsOf('être', null).term, undefined);
});

test('el artículo debe coincidir con el género', () => {
  assert.equal(errorsOf('la chat', 'm').gender, '«la» es femenino: cambia el género o el artículo.');
  assert.equal(errorsOf('une chat', 'm').gender, '«une» es femenino: cambia el género o el artículo.');
  assert.equal(errorsOf('le maison', 'f').gender, '«le» es masculino: cambia el género o el artículo.');
  assert.equal(errorsOf('Le Chat', 'm').gender, undefined);
});

test("l', l’, les y des valen con cualquier género", () => {
  for (const fr of ["l'eau", 'l’eau', 'les enfants', 'des pommes', 'les amis']) {
    assert.deepEqual(errorsOf(fr, 'f'), {}, fr);
    assert.deepEqual(errorsOf(fr, 'm'), {}, fr);
  }
});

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

test('lemmaOf deja enteras las palabras sin género, en minúsculas', () => {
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

test('french.lemmaOf usa el género de los campos', () => {
  assert.equal(french.lemmaOf('L’école', { gender: 'f' }), 'école');
  assert.equal(french.lemmaOf('un peu', { gender: null }), 'un peu');
});

test('duplicateKey ignora mayúsculas, espacios y apóstrofo, pero no los acentos', () => {
  assert.equal(duplicateKey('  La   Maison '), duplicateKey('la maison'));
  assert.equal(duplicateKey('l’eau'), duplicateKey("l'eau"));
  assert.equal(duplicateKey("l' ami"), duplicateKey("l'ami"));
  assert.equal(duplicateKey('l ’ami'), duplicateKey('l’ami'));
  assert.notEqual(duplicateKey('a'), duplicateKey('à'));
  assert.equal(french.duplicateKey('Le  Chat', {}), french.duplicateKey('le chat', {}));
});

test('duplicateKey: acento descompuesto (NFD) y compuesto (NFC) son iguales', () => {
  assert.equal(french.duplicateKey('école'.normalize('NFD')), french.duplicateKey('école'.normalize('NFC')));
});

test('sortKey quita el artículo inicial y el collator ordena sin él', () => {
  assert.equal(french.sortKey('la maison'), 'maison');
  assert.equal(french.sortKey("l'eau"), 'eau');
  assert.equal(french.sortKey('être'), 'être');
  const sorted = ['le pain', 'la tête', "l'eau", 'être', 'la maison', 'la fenêtre']
    .sort((a, b) => french.collator.compare(french.sortKey(a), french.sortKey(b)));
  assert.deepEqual(sorted, ["l'eau", 'être', 'la fenêtre', 'la maison', 'le pain', 'la tête']);
});

test('searchTexts no agrega nada en francés', () => {
  assert.deepEqual(french.searchTexts({ term: 'la maison' }), []);
});

test('checkAnswer acepta acentos faltantes solo si no se exigen', () => {
  assert.deepEqual(french.checkAnswer('ecole', 'école', { requireAccents: false }), { correct: true, accentOnly: true });
  assert.deepEqual(french.checkAnswer('ecole', 'école', { requireAccents: true }), { correct: false, accentOnly: true });
  assert.deepEqual(french.checkAnswer('', 'école', { requireAccents: false }), { correct: false, accentOnly: false });
});

test('csv: columnas del francés y género', () => {
  assert.deepEqual(
    [french.csv.term, french.csv.meaning, french.csv.exampleTerm, french.csv.exampleMeaning],
    ['frances', 'espanol', 'ejemplo_frances', 'ejemplo_espanol'],
  );
  const field = french.csv.fields[0];
  assert.equal(field.column, 'genero');
  assert.equal(field.key, 'gender');
  assert.equal(field.parse('masculino').value, 'm');
  assert.equal(field.parse(' Femenino ').value, 'f');
  assert.equal(field.parse('F').value, 'f');
  assert.equal(field.parse('').value, null);
  assert.equal(field.parse('').problem, undefined);
  assert.equal(field.parse('x').problem, 'El género debe ser m, f o estar vacío.');
  assert.equal(field.format('m'), 'm');
  assert.equal(field.format(null), '');
});

test('textos de la opción de acentos', () => {
  assert.deepEqual(french.formHints, { accent: 'el acento' });
  assert.equal(french.exactLabel, 'Exigir acentos');
  assert.equal(french.exactHelp, 'Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.');
});
