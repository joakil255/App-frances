import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeDoc } from './helpers/fake-doc.js';
import { languageSection } from '../js/screens/progress-section.js';
import { progressSections } from '../js/lib/stats.js';
import { languageRegistry } from '../js/lang/index.js';

const TODAY = '2026-11-23';
const word = (id, lang, term) => ({ id, lang, term, meaning: 'x', fields: { gender: null } });
const masteredCard = (id, direction) => ({
  id: `${id}:${direction}`, introducedOn: '2026-11-01',
  sm2: { reps: 3, interval: 20, due: '2026-12-01' }, leitner: { box: 5, due: '2026-12-01' },
});
const build = (inUse, words = [], cards = {}) => {
  const sections = progressSections({ inUse, words, cards, history: [], algorithm: 'sm2', today: TODAY, languages: languageRegistry });
  return sections.map((s) => languageSection(fakeDoc, s, words.filter((w) => w.lang === s.code).length, sections.length > 1));
};

test('sin palabras: aviso y enlace «Ir a Palabras» a #/vocabulario', () => {
  const [box] = build(['fr']);
  const [link] = box.all('a');
  assert.equal(link.textContent, 'Ir a Palabras');
  assert.equal(link.href, '#/vocabulario');
  assert.equal(link.id, 'progress-words-go');
  assert.equal(box.all('details').length, 0);
});

test('con palabras: barra aria-hidden, estados y sin subtítulo con un idioma', () => {
  const [box] = build(['fr'], [word('w1', 'fr', 'le chat')]);
  assert.equal(box.all('h3').length, 0);
  const bar = box.children.find((c) => c.className === 'progress-states-bar');
  assert.equal(bar.attrs['aria-hidden'], 'true');
  assert.deepEqual(box.all('li').map((li) => li.children[1].textContent), ['1 nueva', '0 en aprendizaje', '0 dominadas']);
});

test('dominadas: details con la lista y el lang de cada palabra', () => {
  const words = [word('i1', 'it', 'il gatto')];
  const cards = { 'i1:it-es': masteredCard('i1', 'it-es'), 'i1:es-it': masteredCard('i1', 'es-it') };
  const [box] = build(['it'], words, cards);
  const [details] = box.all('details');
  assert.equal(details.className, 'progress-details');
  assert.equal(details.children[0].textContent, 'Ver la palabra dominada');
  const list = details.children[1];
  assert.equal(list.className, 'progress-mastered-list');
  assert.equal(list.children[0].children[0].lang, 'it');
  assert.equal(list.children[0].children[0].textContent, 'il gatto');
});

test('con dos idiomas hay un h3 por idioma, en el orden del registro, y la línea del quiz', () => {
  const boxes = build(['fr', 'it']);
  assert.deepEqual(boxes.map((b) => b.all('h3')[0].textContent), ['Francés', 'Italiano']);
  assert.ok(boxes.every((b) => b.children.at(-1).textContent.startsWith('Todavía no hiciste ningún quiz')));
});

test('dominadas: details abierto solo si el idioma estaba abierto', () => {
  const words = [word('i1', 'it', 'il gatto')];
  const cards = { 'i1:it-es': masteredCard('i1', 'it-es'), 'i1:es-it': masteredCard('i1', 'es-it') };
  const sections = progressSections({ inUse: ['it'], words, cards, history: [], algorithm: 'sm2', today: TODAY, languages: languageRegistry });
  const make = (open) => languageSection(fakeDoc, sections[0], 1, false, open).all('details')[0];
  assert.equal(make(new Set(['it'])).open, true);
  assert.equal(make(new Set(['fr'])).open, false);
  assert.equal(make().open, false);
  assert.equal(make().attrs['data-lang'], 'it');
});

test('con varios idiomas vacíos no se repite el id del enlace', () => {
  const ids = build(['fr', 'it']).flatMap((box) => box.all('a')).map((a) => a.id);
  assert.equal(ids.length, 2);
  assert.deepEqual(ids.filter((id) => id === 'progress-words-go'), []);
});
