import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { playWord, hasVoice } from '../js/screens/voice.js';
import { MESSAGES } from '../js/lib/messages.js';
import { french } from '../js/lang/fr.js';
import { italian } from '../js/lang/it.js';

const study = readFileSync(new URL('../js/screens/study.js', import.meta.url), 'utf8');

// --- Cableado en la pantalla Estudiar ---
test('el botón del ejemplo lee exampleTerm con la misma función de voz', () => {
  assert.match(study, /\[data-listen-example\]/);
  assert.match(study, /function listenExample\(\)[\s\S]*?playWord\(\{[^}]*session\.current\.word\.exampleTerm/);
});

test('el botón del ejemplo no califica ni gira la tarjeta', () => {
  const body = study.match(/function listenExample\(\) \{([\s\S]*?)\n {2}\}/)?.[1] ?? '';
  assert.ok(body, 'falta listenExample');
  assert.doesNotMatch(body, /answer\(|revealAnswer|studyStore|front\.hidden|back\.hidden/);
});

test('el atajo O y el botón de la palabra no cambian: siguen leyendo la palabra', () => {
  assert.match(study, /function listen\(\)[\s\S]*?text: session\.current\.word\.term/);
});

// --- playWord (la función compartida): aviso sin voz del idioma y corte del audio anterior ---
const makeNotice = () => ({ hidden: true, children: [], replaceChildren(...c) { this.children = c; } });
const synthWith = (voices) => {
  const calls = [];
  return {
    calls,
    getVoices: () => voices,
    addEventListener() {}, removeEventListener() {},
    cancel: () => calls.push('cancel'),
    speak: (u) => calls.push(`speak:${u.text}`),
  };
};
class FakeUtterance { constructor(text) { this.text = text; } }

beforeEach(() => {
  globalThis.document = { createElement: (tag) => ({ tag, textContent: '' }) };
  globalThis.SpeechSynthesisUtterance = FakeUtterance;
});

test('sin voz francesa muestra el aviso claro y no habla', async () => {
  const synth = synthWith([{ name: 'Inglés', lang: 'en-US', localService: true }]);
  const notice = makeNotice();
  let failed = 0;
  await playWord({ synth, text: 'Je bois de l’eau.', rate: 1, notice, language: french, onFail: () => failed++ });
  assert.equal(notice.hidden, false);
  assert.equal(notice.children[0].textContent, MESSAGES.noFrenchVoice.title);
  assert.equal(failed, 1);
  assert.deepEqual(synth.calls, []);
});

test('sin sistema de voz muestra el aviso de que no hay voz', async () => {
  const notice = makeNotice();
  await playWord({ synth: null, text: 'Bonjour', rate: 1, notice, language: french });
  assert.equal(notice.children[0].textContent, MESSAGES.noSpeech.title);
});

test('con voz francesa detiene lo anterior y luego lee la frase', async () => {
  const synth = synthWith([{ name: 'Fr', lang: 'fr-FR', localService: true }]);
  await playWord({ synth, text: 'Il fait beau, à côté.', rate: 1, notice: makeNotice(), language: french });
  assert.deepEqual(synth.calls, ['cancel', 'speak:Il fait beau, à côté.']);
});

// --- Otro idioma (Etapa 18): la voz y los avisos siguen al idioma activo ---
test('con italiano y solo voz francesa, avisa que no hay voz italiana y no lee con la francesa', async () => {
  const synth = synthWith([{ name: 'Fr', lang: 'fr-FR', localService: true }]);
  const notice = makeNotice();
  let failed = 0;
  await playWord({ synth, text: 'la casa', rate: 1, notice, language: italian, onFail: () => failed++ });
  assert.equal(notice.hidden, false);
  assert.equal(notice.children[0].textContent, 'No hay voz italiana en este dispositivo.');
  assert.match(notice.children[1].textContent, /Italiano \(Italia\)/);
  assert.equal(failed, 1);
  assert.deepEqual(synth.calls, []);
});

test('con italiano y voz it-IT, lee con esa voz', async () => {
  const it = { name: 'It', lang: 'it-IT', localService: true };
  const synth = synthWith([{ name: 'Fr', lang: 'fr-FR', localService: true }, it]);
  const spoken = [];
  synth.speak = (u) => spoken.push(u);
  await playWord({ synth, text: 'la casa', rate: 1, notice: makeNotice(), language: italian });
  assert.equal(spoken.length, 1);
  assert.equal(spoken[0].voice, it);
  assert.equal(spoken[0].text, 'la casa');
});

test('con otro acento del idioma, el aviso nombra el idioma (solo si se pide)', async () => {
  const synth = synthWith([{ name: 'Suiza', lang: 'it-CH', localService: true }]);
  const notice = makeNotice();
  await playWord({ synth, text: 'ciao', rate: 1, notice, language: italian, showAccent: true });
  assert.equal(notice.children[0].textContent, 'Voz italiana con otro acento (it-CH).');
  const frNotice = makeNotice();
  await playWord({ synth: synthWith([{ name: 'Canadá', lang: 'fr-CA', localService: true }]), text: 'bonjour', rate: 1, notice: frNotice, language: french, showAccent: true });
  assert.equal(frNotice.children[0].textContent, 'Voz francesa con otro acento (fr-CA).');
});

test('sin sistema de voz, con italiano, el aviso habla del italiano', async () => {
  const notice = makeNotice();
  await playWord({ synth: null, text: 'ciao', rate: 1, notice, language: italian });
  assert.equal(notice.children[0].textContent, MESSAGES.noSpeech.title);
  assert.equal(notice.children[1].textContent, ' Abre la app en Chrome para oír el italiano.');
});

test('hasVoice busca la voz del idioma dado, nunca la de otro', async () => {
  const onlyFrench = synthWith([{ name: 'Fr', lang: 'fr-FR', localService: true }]);
  assert.equal(await hasVoice(onlyFrench, french), true);
  assert.equal(await hasVoice(onlyFrench, italian), false);
  assert.equal(await hasVoice(synthWith([{ name: 'It', lang: 'it_IT', localService: true }]), italian), true);
  assert.equal(await hasVoice(null, french), false);
});
