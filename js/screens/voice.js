// Oír en el idioma que se estudia desde cualquier pantalla, con los mismos avisos en todas.
// Los avisos se escriben con textContent, nunca como HTML.
import { pickVoice, loadVoices, speak } from '../lib/speech.js';
import { voiceMessages } from '../lib/messages.js';

// Voces ya cargadas de cada sistema de voz (en la app hay uno solo)
const voicesBySynth = new WeakMap();

// Voces que se evitan y alternas del idioma (el chino nunca debe sonar en cantonés)
const voiceOptions = (language) => ({ avoid: language.voiceAvoid ?? [], alternates: language.voiceAlternates ?? [] });

function text(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function show(notice, ...children) {
  notice.replaceChildren(...children);
  notice.hidden = false;
}

// ¿Hay alguna voz del idioma? (puede tardar hasta 2 s mientras el navegador carga las voces)
export async function hasVoice(synth, language) {
  if (!synth) return false;
  return pickVoice(await loadVoices(synth), language.voiceLang, voiceOptions(language)) !== null;
}

// Lee «text» con la mejor voz del idioma. Si no se puede, explica por qué en «notice».
// showAccent: avisar también si la voz es del idioma pero de otra región.
// onFail: se llama una vez si no se pudo leer (sin voz del sistema, sin voz del idioma o fallo del motor).
export async function playWord({ synth, text: phrase, rate, notice, language, showAccent = false, onFail = () => {} }) {
  const messages = voiceMessages(language);
  if (!synth) {
    show(notice, text('strong', messages.noSpeech.title), text('span', ` ${messages.noSpeech.text}`));
    onFail();
    return;
  }
  if (!voicesBySynth.has(synth)) voicesBySynth.set(synth, loadVoices(synth));
  const choice = pickVoice(await voicesBySynth.get(synth), language.voiceLang, voiceOptions(language));
  if (!choice) {
    voicesBySynth.delete(synth); // quizá se instale una voz; se vuelve a buscar la próxima vez
    show(notice, text('strong', messages.noVoice.title), text('span', ` ${messages.noVoice.text}`));
    onFail();
    return;
  }
  if (!choice.exact && showAccent) {
    show(notice, text('span', `Voz ${language.adjectiveFem} con otro acento (${choice.voice.lang}).`));
  }
  speak(synth, choice.voice, phrase, rate, {
    // El motor de voz del teléfono falló: se avisa en vez de quedarse en silencio
    onError: (code) => {
      show(notice,
        text('strong', messages.voiceFailed.title),
        text('span', ` ${messages.voiceFailed.text} (Error: ${code}.)`));
      onFail();
    },
  });
}
