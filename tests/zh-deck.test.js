import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readImport } from '../js/lib/transfer.js';
import { validateWord } from '../js/lib/words.js';
import { chinese } from '../js/lang/zh.js';
import { registryWith } from './helpers/fake-language.js';
import { loadServiceWorker } from './helpers/fake-sw-env.js';

const text = readFileSync(new URL('../data/zh-deck.json', import.meta.url), 'utf8');
const data = JSON.parse(text);
const byTerm = (t) => data.words.find((w) => w.term === t);

test('el mazo de chino es un vocabulario v3 con lang zh y 20 palabras', () => {
  assert.equal(data.format, 'app-frances-vocabulario');
  assert.equal(data.version, 3);
  assert.equal(data.lang, 'zh');
  assert.equal(data.words.length, 20);
});

test('cada palabra pasa validateWord y no hay duplicadas', () => {
  const keys = new Set();
  for (const raw of data.words) {
    const result = validateWord({ lang: 'zh', ...raw }, { language: chinese });
    assert.deepEqual(result.errors, {}, raw.term);
    assert.equal(raw.needsReview, false, raw.term);
    const key = chinese.duplicateKey(raw.term, raw.fields);
    assert.ok(!keys.has(key), `duplicada: ${raw.term}`);
    keys.add(key);
  }
});

test('readImport lee las 20 palabras como válidas', () => {
  const read = readImport(text, 'zh-deck.json', { activeLang: 'zh', languages: registryWith(chinese) });
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'zh');
  assert.equal(read.rows.length, 20);
});

test('chinese.deck apunta al mazo y el service worker lo guarda', () => {
  assert.deepEqual(chinese.deck, { url: 'data/zh-deck.json', name: '20 palabras HSK 1' });
  assert.ok(loadServiceWorker().read('PRECACHE_URLS').includes('data/zh-deck.json'));
});

test('el pinyin de 你好 y 不客气 es el del documento', () => {
  assert.equal(byTerm('你好').fields.pinyin, 'nǐ hǎo');
  assert.equal(byTerm('你好').fields.examplePinyin, 'Nǐ hǎo! Nǐ jiào shénme míngzi?');
  assert.equal(byTerm('不客气').fields.pinyin, 'bù kèqi');
});
