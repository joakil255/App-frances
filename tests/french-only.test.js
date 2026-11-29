import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRENCH_ONLY_SCREENS, FRENCH_ONLY_NOTE, frenchOnlyRoute, renderFrenchOnly } from '../js/screens/french-only.js';

test('las pantallas solo de francés son Construir, Leer y Conversar', () => {
  assert.deepEqual(FRENCH_ONLY_SCREENS, ['build', 'reader', 'chat']);
});

test('frenchOnlyRoute: solo bloquea esas pantallas cuando el idioma no es francés', () => {
  assert.equal(frenchOnlyRoute('reader', 'it'), true);
  assert.equal(frenchOnlyRoute('build', 'it'), true);
  assert.equal(frenchOnlyRoute('chat', 'it'), true);
  assert.equal(frenchOnlyRoute('reader', 'fr'), false);
  assert.equal(frenchOnlyRoute('study', 'it'), false);
  assert.equal(frenchOnlyRoute('learn', 'it'), false);
});

test('renderFrenchOnly escribe título, nota y enlace de vuelta como texto', () => {
  const nodes = { h: { textContent: '' }, n: { textContent: '' }, l: { textContent: '' }, a: { href: '' } };
  const map = { '#french-only-title': nodes.h, '#french-only-note': nodes.n, '#french-only-back-label': nodes.l, '#french-only-back': nodes.a };
  renderFrenchOnly({ querySelector: (s) => map[s] }, { title: 'Leer <b>', backHref: '#/practica', backLabel: 'Practica' });
  assert.equal(nodes.h.textContent, 'Leer <b>');
  assert.equal(nodes.n.textContent, 'Por ahora, solo en francés.');
  assert.equal(FRENCH_ONLY_NOTE, 'Por ahora, solo en francés.');
  assert.equal(nodes.l.textContent, 'Practica');
  assert.equal(nodes.a.href, '#/practica');
});
