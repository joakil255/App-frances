// Frontera del núcleo: js/lib no depende de ningún idioma ni de las pantallas
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../js/', import.meta.url);
// Única excepción permanente: la consulta de palabras solo existe en francés
const ALLOWED = { 'lookup.js': ['../lang/fr.js'] };

// Rutas importadas (import ... from 'x', import 'x' o import('x')) en el texto de un archivo
export function importsOf(text) {
  const found = [];
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;
  for (const match of text.matchAll(pattern)) found.push(match[1]);
  return found;
}

// Imports prohibidos de un archivo: forbidden = prefijos; allowed = rutas exactas permitidas
export function violationsOf(text, forbidden, allowed = []) {
  return importsOf(text).filter((path) => forbidden.some((prefix) => path.startsWith(prefix)) && !allowed.includes(path));
}

function filesIn(dir) {
  return readdirSync(new URL(dir, root)).filter((name) => name.endsWith('.js'));
}

test('importsOf reconoce las formas de import', () => {
  const text = "import { a } from '../lang/fr.js';\nimport '../screens/x.js';\nconst m = await import('../lang/index.js');";
  assert.deepEqual(importsOf(text), ['../lang/fr.js', '../screens/x.js', '../lang/index.js']);
});

test('la comprobación detecta una violación', () => {
  const bad = "import { french } from '../lang/fr.js';\nimport { go } from '../screens/study.js';";
  assert.deepEqual(violationsOf(bad, ['../lang/', '../screens/']), ['../lang/fr.js', '../screens/study.js']);
  assert.deepEqual(violationsOf(bad, ['../lang/', '../screens/'], ['../lang/fr.js']), ['../screens/study.js']);
  assert.deepEqual(violationsOf("import { a } from './words.js';", ['../lang/', '../screens/']), []);
});

test('js/lib no importa de ../lang/ ni de ../screens/ (salvo lookup.js → fr.js)', () => {
  const files = filesIn('lib/');
  assert.ok(files.length > 10);
  for (const name of files) {
    const text = readFileSync(new URL(`lib/${name}`, root), 'utf8');
    assert.deepEqual(violationsOf(text, ['../lang/', '../screens/'], ALLOWED[name] ?? []), [], name);
  }
});

test('la excepción de lookup.js sigue siendo necesaria', () => {
  const text = readFileSync(new URL('lib/lookup.js', root), 'utf8');
  assert.deepEqual(violationsOf(text, ['../lang/']), ['../lang/fr.js']);
});

test('js/lang no importa de ../screens/', () => {
  const files = filesIn('lang/');
  assert.ok(files.length >= 2);
  for (const name of files) {
    const text = readFileSync(new URL(`lang/${name}`, root), 'utf8');
    assert.deepEqual(violationsOf(text, ['../screens/']), [], name);
  }
});
