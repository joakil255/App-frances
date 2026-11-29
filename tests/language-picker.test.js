import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showsLanguageTag, languageTagLabel, switchLanguage } from '../js/screens/language-picker.js';
import { StorageError } from '../js/lib/storage.js';

// --- Cuándo se ve la etiqueta de Aprende ---
test('con un solo idioma en uso la etiqueta no se ve', () => {
  assert.equal(showsLanguageTag(['fr']), false);
});
test('con más de un idioma en uso la etiqueta se ve', () => {
  assert.equal(showsLanguageTag(['fr', 'it']), true);
});
test('sin idiomas en uso (caso límite) la etiqueta no se ve', () => {
  assert.equal(showsLanguageTag([]), false);
});

// --- Nombre accesible de la etiqueta ---
test('el nombre accesible dice el idioma y la acción', () => {
  assert.equal(languageTagLabel('Italiano'), 'Idioma: Italiano. Cambiar idioma');
  assert.equal(languageTagLabel('Francés'), 'Idioma: Francés. Cambiar idioma');
});

// --- Cambiar de idioma: guardar, ir a Aprende y recargar ---
function fakes({ saveError = null } = {}) {
  const calls = [];
  return {
    calls,
    langPrefs: {
      save(code) {
        calls.push(`save:${code}`);
        if (saveError) throw saveError;
      },
    },
    go: (hash) => calls.push(`go:${hash}`),
    reload: () => calls.push('reload'),
  };
}

test('si se guarda, va a Aprende y después recarga, en ese orden', () => {
  const { calls, langPrefs, go, reload } = fakes();
  assert.equal(switchLanguage({ code: 'it', langPrefs, go, reload }), null);
  assert.deepEqual(calls, ['save:it', 'go:#/aprende', 'reload']);
});

test('si no se puede guardar, devuelve el error y no cambia de pantalla ni recarga', () => {
  const error = new StorageError('quota');
  const { calls, langPrefs, go, reload } = fakes({ saveError: error });
  assert.equal(switchLanguage({ code: 'it', langPrefs, go, reload }), error);
  assert.deepEqual(calls, ['save:it']);
});

test('un error que no es de almacenamiento no se esconde', () => {
  const { langPrefs, go, reload } = fakes({ saveError: new TypeError('fallo') });
  assert.throws(() => switchLanguage({ code: 'it', langPrefs, go, reload }), TypeError);
});
