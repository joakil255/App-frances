import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showsLanguageTag, languageTagLabel, switchLanguage, createLanguageChoice } from '../js/screens/language-picker.js';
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

// --- R8: los radios solo eligen; «Cambiar idioma» guarda y recarga ---
const choiceWith = (options = {}) => {
  const f = fakes(options);
  return { ...f, choice: createLanguageChoice({ active: 'fr', langPrefs: f.langPrefs, go: f.go, reload: f.reload }) };
};

test('al empezar está elegido el idioma activo y el botón no se puede usar', () => {
  const { choice } = choiceWith();
  assert.equal(choice.selected(), 'fr');
  assert.equal(choice.canSwitch(), false);
});

test('elegir otro idioma no guarda ni recarga', () => {
  const { calls, choice } = choiceWith();
  choice.select('it');
  assert.deepEqual(calls, []);
});

test('el botón se activa solo si lo elegido es distinto del idioma activo', () => {
  const { choice } = choiceWith();
  choice.select('it');
  assert.equal(choice.canSwitch(), true);
  choice.select('fr');
  assert.equal(choice.canSwitch(), false);
});

test('confirmar guarda lo elegido, va a Aprende y recarga', () => {
  const { calls, choice } = choiceWith();
  choice.select('it');
  assert.equal(choice.confirm(), null);
  assert.deepEqual(calls, ['save:it', 'go:#/aprende', 'reload']);
});

test('confirmar sin haber elegido otro idioma no hace nada', () => {
  const { calls, choice } = choiceWith();
  assert.equal(choice.confirm(), null);
  assert.deepEqual(calls, []);
});

test('si no se puede guardar, vuelve al idioma activo y el botón se desactiva otra vez', () => {
  const error = new StorageError('unavailable');
  const { calls, choice } = choiceWith({ saveError: error });
  choice.select('it');
  assert.equal(choice.confirm(), error);
  assert.deepEqual(calls, ['save:it']);
  assert.equal(choice.selected(), 'fr');
  assert.equal(choice.canSwitch(), false);
});
