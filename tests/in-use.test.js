import { test } from 'node:test';
import assert from 'node:assert/strict';
import { languagesInUse } from '../js/lib/in-use.js';

const codes = ['fr', 'it'];
const study = (cards = {}, history = []) => ({ cards, history });

test('solo palabras fr y activo fr da fr', () => {
  assert.deepEqual(languagesInUse({ words: [{ lang: 'fr' }], study: study(), active: 'fr', codes }), ['fr']);
});

test('el idioma activo cuenta aunque no tenga palabras', () => {
  assert.deepEqual(languagesInUse({ words: [{ lang: 'fr' }], study: study(), active: 'it', codes }), ['fr', 'it']);
});

test('una tarjeta it-es o una respuesta con lang it incluye it', () => {
  const words = [{ lang: 'fr' }];
  const byCard = study({ 'x:it-es': { direction: 'it-es' } });
  assert.deepEqual(languagesInUse({ words, study: byCard, active: 'fr', codes }), ['fr', 'it']);
  const byHistory = study({}, [{ lang: 'it' }]);
  assert.deepEqual(languagesInUse({ words, study: byHistory, active: 'fr', codes }), ['fr', 'it']);
});

test('el resultado sigue el orden de codes', () => {
  const words = [{ lang: 'it' }, { lang: 'fr' }];
  assert.deepEqual(languagesInUse({ words, study: study(), active: 'it', codes }), ['fr', 'it']);
  assert.deepEqual(languagesInUse({ words, study: study(), active: 'it', codes: ['it', 'fr'] }), ['it', 'fr']);
});
