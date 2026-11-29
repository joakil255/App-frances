import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANG_KEY, createLangPrefs } from '../js/lib/lang-prefs.js';
import { StorageError } from '../js/lib/storage.js';

class MemoryStorage {
  constructor(initial = {}) {
    this.data = new Map(Object.entries(initial));
    this.failSet = null;
    this.failGet = null;
  }
  getItem(key) {
    if (this.failGet) throw this.failGet;
    return this.data.has(key) ? this.data.get(key) : null;
  }
  setItem(key, value) {
    if (this.failSet) throw this.failSet;
    this.data.set(key, String(value));
  }
}

const options = { codes: ['fr', 'xx'], fallback: 'fr' };

test('la clave del idioma es app-frances-lang', () => {
  assert.equal(LANG_KEY, 'app-frances-lang');
});

test('sin valor guardado, load da el idioma por defecto', () => {
  assert.equal(createLangPrefs(new MemoryStorage(), options).load(), 'fr');
});

test('lo que se guarda se vuelve a leer', () => {
  const prefs = createLangPrefs(new MemoryStorage(), options);
  prefs.save('xx');
  assert.equal(prefs.load(), 'xx');
});

test('un valor dañado o desconocido da el idioma por defecto', () => {
  for (const bad of ['{', 'zz', '', '{"a":1}']) {
    const backend = new MemoryStorage({ [LANG_KEY]: bad });
    assert.equal(createLangPrefs(backend, options).load(), 'fr', bad);
  }
});

test('si leer lanza, load da el idioma por defecto', () => {
  const backend = new MemoryStorage();
  backend.failGet = new Error('bloqueado');
  assert.equal(createLangPrefs(backend, options).load(), 'fr');
});

test('guardar con la memoria llena lanza un StorageError de cuota', () => {
  const backend = new MemoryStorage();
  backend.failSet = Object.assign(new Error('lleno'), { name: 'QuotaExceededError' });
  assert.throws(() => createLangPrefs(backend, options).save('xx'), (error) => error instanceof StorageError && error.code === 'quota');
});

import { needsFirstChoice, initialWordsFor } from '../js/lib/lang-prefs.js';

test('needsFirstChoice: solo con un teléfono sin datos ni idioma guardado', () => {
  assert.equal(needsFirstChoice(new MemoryStorage()), true);
  assert.equal(needsFirstChoice(new MemoryStorage({ 'app-frances': '[]' })), false);
  assert.equal(needsFirstChoice(new MemoryStorage({ [LANG_KEY]: 'fr' })), false);
  const blocked = { getItem() { throw new Error('bloqueado'); } };
  assert.equal(needsFirstChoice(blocked), false);
});

test('initialWordsFor: las 60 palabras solo con francés', () => {
  const words = [{ term: 'a' }];
  assert.equal(initialWordsFor('fr', words), words);
  assert.deepEqual(initialWordsFor('zh', words), []);
});
