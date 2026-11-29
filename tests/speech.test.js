import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATES, pickFrenchVoice, pickVoice, loadVoices, speak } from '../js/lib/speech.js';

const voice = (name, lang, localService = true) => ({ name, lang, localService });

test('velocidades normal y lenta', () => {
  assert.deepEqual(RATES, { normal: 1, slow: 0.6 });
});

test('prefiere una voz fr-FR local', () => {
  const local = voice('Local', 'fr-FR', true);
  const result = pickFrenchVoice([voice('Inglés', 'en-US'), voice('Canadá', 'fr-CA'), voice('Red', 'fr-FR', false), local]);
  assert.deepEqual(result, { voice: local, exact: true });
});

test('si no hay fr-FR local, usa una fr-FR remota', () => {
  const remote = voice('Red', 'fr-FR', false);
  assert.deepEqual(pickFrenchVoice([voice('Canadá', 'fr-CA'), remote]), { voice: remote, exact: true });
});

test('acepta el formato de Android fr_FR', () => {
  const android = voice('Android', 'fr_FR');
  assert.deepEqual(pickFrenchVoice([android]), { voice: android, exact: true });
});

test('con solo otra voz francesa, la usa y avisa que no es de Francia', () => {
  const canada = voice('Canadá', 'fr-CA');
  assert.deepEqual(pickFrenchVoice([voice('Español', 'es-ES'), canada]), { voice: canada, exact: false });
});

test('sin voz francesa devuelve null', () => {
  assert.equal(pickFrenchVoice([voice('Español', 'es-ES')]), null);
  assert.equal(pickFrenchVoice([]), null);
});

class FakeSynth extends EventTarget {
  constructor(voices = []) {
    super();
    this.voices = voices;
    this.calls = [];
  }
  getVoices() {
    return this.voices;
  }
  cancel() {
    this.calls.push(['cancel']);
  }
  speak(utterance) {
    this.calls.push(['speak', utterance]);
  }
}

test('loadVoices devuelve las voces si ya están cargadas', async () => {
  const voices = [voice('A', 'fr-FR')];
  assert.deepEqual(await loadVoices(new FakeSynth(voices)), voices);
});

test('loadVoices espera a voiceschanged si la lista llega vacía', async () => {
  const synth = new FakeSynth([]);
  const pending = loadVoices(synth, 1000);
  synth.voices = [voice('A', 'fr-FR')];
  synth.dispatchEvent(new Event('voiceschanged'));
  assert.equal((await pending).length, 1);
});

test('loadVoices ignora un voiceschanged con la lista todavía vacía (Chrome en Android)', async () => {
  const synth = new FakeSynth([]);
  const pending = loadVoices(synth, 1000);
  synth.dispatchEvent(new Event('voiceschanged')); // primer aviso: 0 voces
  synth.voices = [voice('A', 'fr-FR')];
  synth.dispatchEvent(new Event('voiceschanged')); // segundo aviso: ya hay voces
  assert.equal((await pending).length, 1);
});

test('loadVoices se rinde tras el tiempo de espera con la lista vacía', async () => {
  assert.deepEqual(await loadVoices(new FakeSynth([]), 20), []);
});

test('speak cancela lo que suena y lee el texto con la voz y la velocidad', () => {
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const synth = new FakeSynth();
  const french = voice('A', 'fr-FR');
  speak(synth, french, 'la fenêtre', RATES.slow, { Utterance: FakeUtterance });
  assert.equal(synth.calls[0][0], 'cancel');
  const utterance = synth.calls[1][1];
  assert.equal(utterance.text, 'la fenêtre');
  assert.equal(utterance.voice, french);
  assert.equal(utterance.lang, 'fr-FR');
  assert.equal(utterance.rate, 0.6);
});

test('si el motor de voz falla, speak avisa con el código del error', () => {
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const synth = new FakeSynth();
  const errors = [];
  speak(synth, null, 'bonjour', RATES.normal, { Utterance: FakeUtterance, onError: (code) => errors.push(code) });
  const utterance = synth.calls[1][1];
  utterance.onerror({ error: 'synthesis-failed' });
  assert.deepEqual(errors, ['synthesis-failed']);
});

test('cortar una lectura con otra (interrupted o canceled) no es un error para el usuario', () => {
  class FakeUtterance {
    constructor(text) {
      this.text = text;
    }
  }
  const synth = new FakeSynth();
  const errors = [];
  speak(synth, null, 'bonjour', RATES.normal, { Utterance: FakeUtterance, onError: (code) => errors.push(code) });
  const utterance = synth.calls[1][1];
  utterance.onerror({ error: 'interrupted' });
  utterance.onerror({ error: 'canceled' });
  assert.deepEqual(errors, []);
});

test('speak llama a onStart y onEnd de la frase', () => {
  const spoken = [];
  const synth = { cancel() {}, speak(u) { spoken.push(u); } };
  class U { constructor(text) { this.text = text; } }
  const calls = [];
  speak(synth, null, 'Salut', 1, { Utterance: U, onStart: () => calls.push('start'), onEnd: () => calls.push('end') });
  spoken[0].onstart();
  spoken[0].onend();
  assert.deepEqual(calls, ['start', 'end']);
});

test('speak devuelve el utterance para que quien llama lo conserve', () => {
  const spoken = [];
  const synth = { cancel() {}, speak(u) { spoken.push(u); } };
  class U { constructor(text) { this.text = text; } }
  const utterance = speak(synth, null, 'Salut', 1, { Utterance: U });
  assert.equal(utterance, spoken[0]);
});

test('pickVoice elige it-IT con exact true', () => {
  const it = voice('It', 'it-IT');
  assert.deepEqual(pickVoice([voice('Fr', 'fr-FR'), it], 'it-IT'), { voice: it, exact: true });
});

test('pickVoice entiende el formato de Android it_IT', () => {
  const it = voice('It', 'it_IT');
  assert.deepEqual(pickVoice([it], 'it-IT'), { voice: it, exact: true });
});

test('pickVoice con it-CH da exact false', () => {
  const ch = voice('Ch', 'it-CH');
  assert.deepEqual(pickVoice([ch], 'it-IT'), { voice: ch, exact: false });
});

test('pickVoice nunca elige una voz de otro idioma', () => {
  assert.equal(pickVoice([voice('Fr', 'fr-FR'), voice('En', 'en-US')], 'it-IT'), null);
});

// --- Chino: nunca cantonés ---
const zhOptions = { avoid: ['zh-HK', 'zh-MO', 'yue'], alternates: ['cmn-CN', 'cmn-Hans-CN'] };

test('pickVoice con avoid: solo voces cantonesas da null', () => {
  assert.equal(pickVoice([voice('A', 'yue-HK'), voice('B', 'zh-HK')], 'zh-CN', zhOptions), null);
});

test('pickVoice con avoid: salta zh-HK y usa zh-TW (no exacta)', () => {
  const tw = voice('TW', 'zh-TW');
  assert.deepEqual(pickVoice([voice('HK', 'zh-HK'), tw], 'zh-CN', zhOptions), { voice: tw, exact: false });
});

test('pickVoice con alternates: cmn-CN cuenta como exacta', () => {
  const cmn = voice('CMN', 'cmn-CN');
  assert.deepEqual(pickVoice([voice('TW', 'zh-TW'), cmn], 'zh-CN', zhOptions), { voice: cmn, exact: true });
});

test('pickVoice prefiere la zh-CN local a la remota', () => {
  const local = voice('L', 'zh-CN', true);
  assert.deepEqual(pickVoice([voice('R', 'zh-CN', false), local], 'zh-CN', zhOptions), { voice: local, exact: true });
});

test('pickVoice con avoid entiende zh_HK de Android y mayúsculas', () => {
  assert.equal(pickVoice([voice('A', 'zh_HK'), voice('B', 'YUE')], 'zh-CN', zhOptions), null);
});

test('pickVoice con la base de un alterno (cmn) acepta cmn-TW como no exacta', () => {
  const tw = voice('T', 'cmn-TW');
  assert.deepEqual(pickVoice([tw], 'zh-CN', zhOptions), { voice: tw, exact: false });
});

// Android puede describir la voz con la escritura: «zh_CN-#Hans», «zh_CN_#Hans»
test('pickVoice: zh_CN-#Hans (Android) es la voz exacta de zh-CN', () => {
  const hans = voice('Hans', 'zh_CN-#Hans');
  assert.deepEqual(pickVoice([voice('TW', 'zh-TW'), hans], 'zh-CN', zhOptions), { voice: hans, exact: true });
  const underscore = voice('Hans2', 'zh_CN_#Hans');
  assert.deepEqual(pickVoice([underscore], 'zh-CN', zhOptions), { voice: underscore, exact: true });
});

test('pickVoice: zh-Hans-CN (con escritura) también es exacta', () => {
  const hansCn = voice('HansCN', 'zh-Hans-CN');
  assert.deepEqual(pickVoice([hansCn], 'zh-CN', zhOptions), { voice: hansCn, exact: true });
});

test('pickVoice: el cantonés con escritura (zh-Hant-HK, yue_HK-#Hant) nunca se elige', () => {
  assert.equal(pickVoice([voice('A', 'zh-Hant-HK'), voice('B', 'yue_HK-#Hant'), voice('C', 'zh_HK_#Hant')], 'zh-CN', zhOptions), null);
});

test('pickVoice: fr_FR, it_IT y de-DE siguen igual', () => {
  const fr = voice('Fr', 'fr_FR');
  assert.deepEqual(pickVoice([fr], 'fr-FR'), { voice: fr, exact: true });
  const ch = voice('Ch', 'it-CH');
  assert.deepEqual(pickVoice([ch], 'it-IT'), { voice: ch, exact: false });
  const de = voice('De', 'de-DE');
  assert.deepEqual(pickVoice([de], 'de-DE'), { voice: de, exact: true });
});
