import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readImport } from '../js/lib/transfer.js';
import { validateWord } from '../js/lib/words.js';
import { italian } from '../js/lang/it.js';
import { registryWith } from './helpers/fake-language.js';
import { loadServiceWorker } from './helpers/fake-sw-env.js';
import { textProblems } from './helpers/content-checks.js';

const text = readFileSync(new URL('../data/it-deck.json', import.meta.url), 'utf8');
const data = JSON.parse(text);

test('el mazo de italiano es un vocabulario v3 con lang it y 20 palabras', () => {
  assert.equal(data.format, 'app-frances-vocabulario');
  assert.equal(data.version, 3);
  assert.equal(data.lang, 'it');
  assert.equal(data.words.length, 20);
});

test('cada palabra pasa validateWord y no hay duplicadas', () => {
  const keys = new Set();
  for (const raw of data.words) {
    const result = validateWord({ lang: 'it', ...raw }, { language: italian });
    assert.deepEqual(result.errors, {}, raw.term);
    assert.deepEqual(textProblems(raw.term), [], raw.term);
    assert.deepEqual(textProblems(raw.exampleTerm), [], raw.term);
    const key = italian.duplicateKey(raw.term);
    assert.ok(!keys.has(key), `duplicada: ${raw.term}`);
    keys.add(key);
  }
});

test('readImport lee las 20 palabras como válidas', () => {
  const read = readImport(text, 'it-deck.json', { activeLang: 'it', languages: registryWith(italian) });
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'it');
  assert.equal(read.rows.length, 20);
});

test('italian.deck apunta al mazo y el service worker lo guarda', () => {
  assert.deepEqual(italian.deck, { url: 'data/it-deck.json', name: '20 palabras A1' });
  assert.ok(loadServiceWorker().read('PRECACHE_URLS').includes('data/it-deck.json'));
});
