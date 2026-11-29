import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, getLanguage, languageRegistry } from '../js/lang/index.js';
import { french } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';
import { fake, registryWith } from './helpers/fake-language.js';

const SHAPE = {
  code: 'string', name: 'string', htmlLang: 'string', voiceLang: 'string', collator: 'object', fieldKeys: 'object',
  normalizeTerm: 'function', cleanFields: 'function', validateFields: 'function', lemmaOf: 'function',
  duplicateKey: 'function', sortKey: 'function', searchTexts: 'function', checkAnswer: 'function', csv: 'object',
  formFields: 'object', adjectiveFem: 'string',
};

for (const language of [...LANGUAGES, fake]) {
  test(`el idioma «${language.code}» cumple el contrato`, () => {
    for (const [key, type] of Object.entries(SHAPE)) assert.equal(typeof language[key], type, key);
    assert.ok(language.collator instanceof Intl.Collator);
    assert.ok(Array.isArray(language.fieldKeys));
    assert.ok(Array.isArray(language.formFields));
    for (const field of language.formFields) {
      for (const prop of ['key', 'label', 'kind']) assert.equal(typeof field[prop], 'string', `formFields.${prop}`);
      assert.ok(language.fieldKeys.includes(field.key), field.key);
    }
    assert.ok(language.adjectiveFem.length > 0);
    if (language.deck !== null) {
      assert.equal(typeof language.deck.url, 'string');
      assert.equal(typeof language.deck.name, 'string');
    } else {
      assert.equal(language.deck, null);
    }
    for (const key of ['term', 'meaning', 'exampleTerm', 'exampleMeaning']) {
      assert.equal(typeof language.csv[key], 'string', `csv.${key}`);
    }
    assert.ok(Array.isArray(language.csv.fields));
    assert.equal(language.csv.fields.length, language.fieldKeys.length);
    for (const field of language.csv.fields) {
      assert.equal(typeof field.column, 'string');
      assert.ok(language.fieldKeys.includes(field.key));
      assert.equal(typeof field.parse, 'function');
      assert.equal(typeof field.format, 'function');
    }
    const cleaned = language.cleanFields({});
    assert.deepEqual(Object.keys(cleaned), language.fieldKeys);
    // El chino exige caracteres y pinyin: se prueba con una palabra válida suya
    const valid = language.code === 'zh' ? { term: '你好', fields: { ...cleaned, pinyin: 'nǐ hǎo' } } : { term: 'mot', fields: cleaned };
    assert.deepEqual(language.validateFields(valid.term, valid.fields), {});
    assert.equal(typeof language.sortKey('mot'), 'string');
    assert.ok(Array.isArray(language.searchTexts({ term: 'mot', fields: cleaned })));
    assert.equal(language.checkAnswer('a', 'a', { requireAccents: true }).correct, true);
  });
}

test('los códigos de idioma no se repiten', () => {
  const codes = LANGUAGES.map((l) => l.code);
  assert.equal(new Set(codes).size, codes.length);
});

test('getLanguage devuelve el idioma o null', () => {
  assert.equal(getLanguage('fr'), french);
  assert.equal(getLanguage('it'), italian);
  assert.equal(getLanguage('xx'), null);
  assert.equal(getLanguage(undefined), null);
});

test('el registro lista los códigos', () => {
  assert.deepEqual(languageRegistry.codes(), ['fr', 'it', 'de', 'zh']);
  assert.equal(languageRegistry.get('fr'), french);
});

test('registryWith arma un registro de prueba', () => {
  const registry = registryWith(french, fake);
  assert.deepEqual(registry.codes(), ['fr', 'xx']);
  assert.equal(registry.get('xx'), fake);
  assert.equal(registry.get('zz'), null);
});
