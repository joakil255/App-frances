import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initFirstUse } from '../js/screens/first-use.js';
import { StorageError } from '../js/lib/storage.js';

// DOM mínimo: solo lo que usa initFirstUse
class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.listeners = {};
    this.hidden = false;
    this.focused = false;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  focus() { this.focused = true; }
  get text() { return `${this.textContent ?? ''}${this.children.map((c) => c.text).join('')}`; }
}
function setup(save) {
  const els = {};
  for (const id of ['first-use-options', 'first-use-start', 'first-use-notice', 'first-use-title']) els[id] = new FakeEl(id);
  els['first-use-notice'].hidden = true;
  const root = { querySelector: (sel) => els[sel.slice(1)] };
  const doc = { createElement: (tag) => new FakeEl(tag) };
  const calls = [];
  const langPrefs = { save: (code) => { calls.push(['save', code]); save?.(code); } };
  const languages = [{ code: 'fr', name: 'Francés' }, { code: 'zh', name: 'Chino' }];
  initFirstUse({ root, doc, languages, langPrefs, go: (h) => calls.push(['go', h]), reload: () => calls.push(['reload']) });
  return { els, calls };
}

test('dibuja un radio por idioma, con francés marcado, y enfoca el título', () => {
  const { els } = setup();
  const inputs = els['first-use-options'].children.filter((c) => c.tag === 'input');
  assert.deepEqual(inputs.map((i) => [i.value, i.checked]), [['fr', true], ['zh', false]]);
  assert.equal(els['first-use-title'].focused, true);
});

test('«Empezar» guarda el idioma elegido, va a Aprende y recarga', () => {
  const { els, calls } = setup();
  els['first-use-options'].listeners.change({ target: { value: 'zh' } });
  els['first-use-start'].listeners.click();
  assert.deepEqual(calls, [['save', 'zh'], ['go', '#/aprende'], ['reload']]);
});

test('si guardar falla, muestra el aviso y lo enfoca sin recargar', () => {
  const { els, calls } = setup(() => { throw new StorageError('quota', 'x'); });
  els['first-use-start'].listeners.click();
  assert.deepEqual(calls, [['save', 'fr']]);
  assert.equal(els['first-use-notice'].hidden, false);
  assert.equal(els['first-use-notice'].focused, true);
  assert.ok(els['first-use-notice'].text.length > 0);
});
