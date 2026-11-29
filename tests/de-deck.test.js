import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readImport } from '../js/lib/transfer.js';
import { validateWord } from '../js/lib/words.js';
import { german } from '../js/lang/de.js';
import { registryWith } from './helpers/fake-language.js';
import { loadServiceWorker } from './helpers/fake-sw-env.js';
import { textProblems } from './helpers/content-checks.js';

const text = readFileSync(new URL('../data/de-deck.json', import.meta.url), 'utf8');
const data = JSON.parse(text);

test('el mazo de alemán es un vocabulario v3 con lang de y 20 palabras', () => {
  assert.equal(data.format, 'app-frances-vocabulario');
  assert.equal(data.version, 3);
  assert.equal(data.lang, 'de');
  assert.equal(data.words.length, 20);
});

test('cada palabra pasa validateWord y no hay duplicadas', () => {
  const keys = new Set();
  for (const raw of data.words) {
    const result = validateWord({ lang: 'de', ...raw }, { language: german });
    assert.deepEqual(result.errors, {}, raw.term);
    assert.deepEqual(textProblems(raw.term), [], raw.term);
    assert.deepEqual(textProblems(raw.exampleTerm), [], raw.term);
    const key = german.duplicateKey(raw.term);
    assert.ok(!keys.has(key), `duplicada: ${raw.term}`);
    keys.add(key);
  }
});

test('readImport lee las 20 palabras como válidas', () => {
  const read = readImport(text, 'de-deck.json', { activeLang: 'de', languages: registryWith(german) });
  assert.equal(read.fatal, null);
  assert.equal(read.lang, 'de');
  assert.equal(read.rows.length, 20);
});

test('german.deck apunta al mazo y el service worker lo guarda', () => {
  assert.deepEqual(german.deck, { url: 'data/de-deck.json', name: '20 palabras A1-A2' });
  assert.ok(loadServiceWorker().read('PRECACHE_URLS').includes('data/de-deck.json'));
});

test('das Wasser no tiene plural y der Kaffee es die Kaffees', () => {
  const byTerm = (t) => data.words.find((w) => w.term === t);
  assert.equal(byTerm('das Wasser').fields.plural, null);
  assert.equal(byTerm('der Kaffee').fields.plural, 'die Kaffees');
});
