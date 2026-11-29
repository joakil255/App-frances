import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DIRECTION_SETTINGS, directionOf, directionsOf, langOfDirection } from '../js/lib/scheduler.js';

test('los ajustes de dirección son genéricos: del idioma al español y al revés', () => {
  assert.deepEqual(DIRECTION_SETTINGS, ['to-es', 'from-es']);
});

test('directionOf arma la dirección de la tarjeta con el idioma', () => {
  assert.equal(directionOf('fr', 'to-es'), 'fr-es');
  assert.equal(directionOf('fr', 'from-es'), 'es-fr');
  assert.equal(directionOf('xx', 'to-es'), 'xx-es');
  assert.equal(directionOf('xx', 'from-es'), 'es-xx');
});

test('directionOf rechaza un ajuste desconocido', () => {
  assert.throws(() => directionOf('fr', 'fr-es'));
});

test('directionsOf da las dos direcciones de un idioma', () => {
  assert.deepEqual(directionsOf('fr'), ['fr-es', 'es-fr']);
  assert.deepEqual(directionsOf('xx'), ['xx-es', 'es-xx']);
});

test('langOfDirection saca el idioma de la dirección de una tarjeta', () => {
  assert.equal(langOfDirection('fr-es'), 'fr');
  assert.equal(langOfDirection('es-fr'), 'fr');
  assert.equal(langOfDirection('es-de'), 'de');
  assert.equal(langOfDirection('x'), null);
  assert.equal(langOfDirection('fr-es-x'), null);
  assert.equal(langOfDirection(''), null);
  assert.equal(langOfDirection(undefined), null);
});
