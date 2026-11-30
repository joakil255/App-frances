// Pantalla Quiz: elegir modo, preguntas con respuesta inmediata y resumen.
// Es práctica: guarda cada respuesta en el historial, pero no cambia las tarjetas de Estudiar.
// Todo texto del usuario va con textContent.
import { wordsOfLang } from '../lib/words.js';
import { resolveRoute } from '../lib/router.js';
import { StorageError } from '../lib/storage.js';
import { storageMessage } from '../lib/messages.js';
import { RATES } from '../lib/speech.js';
import { localDate } from '../lib/dates.js';
import {
  MODES, modeStatus, pickQuizWords, pickDirection, buildChoiceOptions, expectedAnswer, dictationText, summarizeQuiz,
} from '../lib/quiz.js';
import { createQuizPrefs } from '../lib/quiz-prefs.js';
import { playWord, hasVoice } from './voice.js';
import { fillReading } from './vocabulary.js';

const $ = (selector, root = document) => root.querySelector(selector);
const PINYIN_LANG = 'zh-Latn-pinyin';

// Caracteres y pinyin de la palabra («你好 · nǐ hǎo»); null si el idioma no tiene lectura o falta el pinyin
export function quizReading(language, word) {
  if (!language.reading) return null;
  const reading = word.fields?.[language.reading.term];
  return reading ? `${word.term} · ${reading}` : null;
}

// Pinyin bajo la pregunta: solo de caracteres a español (en escribir y dictado es la respuesta)
export function questionReading(language, word, { mode, direction, answered, setting }) {
  if (!language.reading || mode !== 'choice' || direction === 'from-es') return null;
  if (setting !== 'always' && !answered) return null;
  return word.fields?.[language.reading.term] || null;
}

// Pinyin de la frase de ejemplo; null si no hay frase o el idioma no tiene lectura
export function exampleReading(language, word) {
  if (!language.reading?.example || !word.exampleTerm) return null;
  return word.fields?.[language.reading.example] || null;
}

// Textos del quiz que nombran el idioma (con francés, los mismos de index.html)
// own: los textos propios del idioma (chino); sin ellos, los de siempre
export function quizTexts({ name, exactLabel, exactHelp, quizTexts: own = {} }) {
  const lower = name.toLowerCase();
  return {
    prompt: { choice: name, write: 'Español', dictation: 'Dictado' },
    answer: {
      write: own.answerLabel ?? `Escribe en ${lower} (con artículo)`,
      dictation: own.answerLabel ?? 'Escribe lo que oyes',
    },
    modes: {
      choice: own.choiceMode ?? `Ves una palabra en ${lower} y eliges su traducción.`,
      writeName: own.writeName ?? `Escribir en ${lower}`,
      write: own.writeMode ?? `Ves la palabra en español y la escribes en ${lower}, con su artículo.`,
      dictation: own.dictationMode ?? `Oyes una frase en ${lower} y la escribes.`,
    },
    listen: `Oír en ${lower}`,
    listenExample: `Oír el ejemplo en ${lower}`,
    exactLabel,
    exactHelp,
  };
}

// Título de la respuesta: el símbolo es decoración; el texto dice el resultado
export function feedbackTitle({ correct, accentOnly, formHint }, formHints) {
  const name = formHints[formHint ?? 'accent'];
  if (correct) return accentOnly ? `Correcto, pero ojo con ${name}` : 'Correcto';
  return accentOnly ? `Solo te falló ${name}` : 'Incorrecto';
}

// Lo que muestra el resumen por cada fallada
// Con lectura: «你好 · nǐ hǎo — hola» en todo modo y dirección; sin lectura, lo de siempre
export function failedSummary(language, { word, mode, typed }) {
  if (language.reading) return { question: quizReading(language, word) ?? word.term, answer: word.meaning, typed };
  return {
    question: { choice: word.term, write: word.meaning, dictation: word.exampleTerm }[mode],
    answer: { choice: word.meaning, write: word.term, dictation: word.exampleMeaning || word.term }[mode],
    typed,
  };
}

function textEl(tag, text, { className, lang } = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  if (lang) node.setAttribute('lang', lang);
  return node;
}

export function initQuiz({ wordStore, studyStore, synth, language, backend, now = () => new Date(), random = Math.random }) {
  // Solo las palabras del idioma activo
  const myWords = () => wordsOfLang(wordStore.getWords(), language.code);
  const notice = $('#quiz-notice');
  const start = $('#quiz-start');
  const question = $('#quiz-question');
  const summary = $('#quiz-summary');
  const accentsBox = $('#quiz-require-accents');
  const card = $('#quiz-card');
  const prompt = $('#quiz-prompt');
  const promptListen = $('#quiz-prompt-listen');
  const voiceButtons = $('#quiz-voice');
  const exampleListen = $('#quiz-example-listen');
  const optionsBox = $('#quiz-options');
  const optionButtons = [...optionsBox.querySelectorAll('.quiz-option')];
  const form = $('#quiz-answer-form');
  const input = $('#quiz-answer');
  const inputError = $('#quiz-answer-error');
  const feedback = $('#quiz-feedback');
  const texts = quizTexts(language);
  const { htmlLang } = language;

  // Textos y lang del idioma activo
  const modeButton = (mode) => $(`[data-mode="${mode}"]`, start);
  $('.quiz-mode-text', modeButton('choice')).textContent = texts.modes.choice;
  $('.quiz-mode-name', modeButton('write')).textContent = texts.modes.writeName;
  $('.quiz-mode-text', modeButton('write')).textContent = texts.modes.write;
  $('.quiz-mode-text', modeButton('dictation')).textContent = texts.modes.dictation;
  for (const button of [promptListen, $('#quiz-feedback-listen')]) button.setAttribute('aria-label', texts.listen);
  exampleListen.setAttribute('aria-label', texts.listenExample);
  $('label[for=quiz-require-accents]').textContent = texts.exactLabel;
  $('#quiz-accents-help').textContent = texts.exactHelp;
  for (const node of question.querySelectorAll('[lang]:not([lang="zh-Latn-pinyin"])')) node.setAttribute('lang', htmlLang);
  // Con lectura se escribe el pinyin (el campo ya va sin mayúscula automática)
  if (language.reading) {
    input.setAttribute('lang', PINYIN_LANG);
    $('#quiz-typed-text').setAttribute('lang', PINYIN_LANG);
  }

  // Ajuste del pinyin: se guarda aparte; si no se puede, vale mientras la app siga abierta
  const quizPrefs = createQuizPrefs(backend);
  let { questionPinyin } = quizPrefs.load();
  for (const radio of start.querySelectorAll('[name="quiz-question-pinyin"]')) {
    radio.checked = radio.value === questionPinyin;
    radio.addEventListener('change', () => {
      questionPinyin = radio.value;
      quizPrefs.save({ questionPinyin });
    });
  }

  // null fuera de un quiz; si no: { mode, words, index, results, requireAccents, options, direction, answered }
  let session = null;
  let voiceReady = null; // null = comprobando
  let saving = false;

  // --- Avisos ---
  function showNotice(title, text) {
    notice.replaceChildren(textEl('strong', title), textEl('span', ` ${text}`));
    notice.hidden = false;
  }
  function clearNotice() {
    notice.hidden = true;
    notice.replaceChildren();
  }
  function storageProblem(error) {
    if (!(error instanceof StorageError)) throw error;
    const { title, text } = storageMessage(error);
    showNotice(title, text);
  }

  function showPart(part) {
    start.hidden = part !== 'start';
    question.hidden = part !== 'question';
    summary.hidden = part !== 'summary';
  }

  // --- Inicio ---
  function renderStart() {
    session = null;
    const noWords = myWords().length === 0;
    $('#quiz-empty').hidden = !noWords;
    $('#quiz-empty-actions').hidden = !noWords;
    // Sin palabras no hay modos que elegir
    for (const child of start.children) {
      if (child.id !== 'quiz-empty' && child.id !== 'quiz-empty-actions') child.hidden = noWords;
    }
    const status = modeStatus({ words: myWords(), hasVoice: voiceReady, voiceAdjective: language.adjectiveFem,
      needsExample: language.dictationNeedsExample ?? true, languageName: language.name });
    for (const mode of MODES) {
      const button = $(`[data-mode="${mode}"]`, start);
      const reason = $(`#quiz-mode-${mode}-reason`);
      button.disabled = !status[mode].available;
      reason.textContent = status[mode].reason ?? '';
      reason.hidden = status[mode].available;
    }
    accentsBox.closest('.field').hidden = noWords;
    $('#quiz-accents-help').hidden = noWords;
    accentsBox.checked = studyStore.getState().settings.requireAccents;
    $('#quiz-pinyin-setting').hidden = noWords || !language.reading;
    showPart('start');
  }
  function refreshStart() {
    if (!start.hidden) renderStart();
  }

  async function checkVoice() {
    voiceReady = null;
    refreshStart();
    voiceReady = await hasVoice(synth, language);
    refreshStart();
  }

  accentsBox.addEventListener('change', async () => {
    const wanted = accentsBox.checked;
    try {
      await studyStore.saveSettings({ requireAccents: wanted });
      clearNotice();
    } catch (error) {
      accentsBox.checked = !wanted; // no se guardó: la casilla vuelve a su valor
      storageProblem(error);
    }
  });

  for (const mode of MODES) {
    $(`[data-mode="${mode}"]`, start).addEventListener('click', () => startQuiz(mode));
  }

  // --- Preguntas ---
  function startQuiz(mode) {
    const words = pickQuizWords({ words: myWords(), cards: studyStore.getState().cards, mode, random,
      needsExample: language.dictationNeedsExample ?? true });
    if (words.length === 0) return;
    clearNotice();
    session = {
      mode, words, index: 0, results: [], requireAccents: studyStore.getState().settings.requireAccents,
      options: null, direction: undefined, answered: false,
    };
    showQuestion();
  }

  const currentWord = () => session.words[session.index];
  const speakWord = (text, rate = RATES.normal) => playWord({ synth, text, rate, notice, language });

  function showPromptReading() {
    const { mode, direction, answered } = session;
    fillReading($('#quiz-prompt-reading'), questionReading(language, currentWord(), { mode, direction, answered, setting: questionPinyin }));
  }

  function showQuestion() {
    const { mode, words, index } = session;
    const word = currentWord();
    session.answered = false;
    session.options = null;
    // Opción múltiple: cada pregunta elige su dirección (en chino, a veces del español a los caracteres)
    session.direction = mode === 'choice' ? pickDirection(language.choiceDirections, random) : undefined;
    const reverse = session.direction === 'from-es';
    const showsTerm = mode === 'choice' && !reverse;
    $('#quiz-progress').textContent = `Pregunta ${index + 1} de ${words.length}`;
    $('#quiz-bar-fill').style.width = `${(index / words.length) * 100}%`;

    // Al revés, la pregunta es el significado, en español
    $('#quiz-prompt-label').textContent = reverse ? texts.prompt.write : texts.prompt[mode];
    prompt.hidden = mode === 'dictation';
    prompt.textContent = showsTerm ? word.term : mode === 'dictation' ? '' : word.meaning;
    if (showsTerm) prompt.setAttribute('lang', htmlLang);
    else prompt.removeAttribute('lang');
    showPromptReading();
    // Sin voz del idioma no hay botón de escuchar (nunca lee con la voz de otro idioma)
    promptListen.hidden = mode !== 'choice' || voiceReady === false;
    if (reverse) promptListen.hidden = true; // delataría la respuesta
    voiceButtons.hidden = mode !== 'dictation';

    optionsBox.hidden = mode !== 'choice';
    if (mode === 'choice') {
      session.options = buildChoiceOptions({ word, words: myWords(), random, direction: session.direction });
      optionButtons.forEach((button, i) => {
        const option = session.options[i];
        // Con caracteres repetidos puede haber menos de 4 opciones: las que sobran se ocultan
        button.hidden = !option;
        if (!option) return;
        const text = $('.quiz-option-text', button);
        text.textContent = option.text; // también borra el pinyin de la pregunta anterior
        if (reverse) text.setAttribute('lang', htmlLang);
        else text.removeAttribute('lang');
        $('.quiz-option-mark', button).textContent = '';
        button.classList.remove('is-correct', 'is-wrong');
        button.disabled = false;
      });
    }

    form.hidden = mode === 'choice';
    $('#quiz-answer-label').textContent = texts.answer[mode] ?? '';
    input.value = '';
    setInputError('');
    feedback.hidden = true;
    showPart('question');

    if (mode === 'choice') card.focus();
    else input.focus(); // abre el teclado en pantalla
    // El dictado suena solo: siempre llega aquí tras un toque (Empezar o Siguiente)
    if (mode === 'dictation') speakWord(dictationText(word, language));
  }

  function setInputError(text) {
    inputError.textContent = text;
    inputError.hidden = !text;
    if (text) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  // Guarda primero; si no se puede, aviso y la pregunta no avanza. Devuelve si se guardó.
  async function record(result) {
    if (!session || session.answered || saving) return false;
    const stamp = now();
    const { mode } = session;
    const entry = {
      kind: 'quiz', lang: language.code, at: stamp.toISOString(), date: localDate(stamp), wordId: currentWord().id,
      mode, correct: result.correct, accentOnly: result.accentOnly,
    };
    saving = true;
    try {
      await studyStore.recordQuizAnswer(entry);
    } catch (error) {
      storageProblem(error);
      return false;
    } finally {
      saving = false;
    }
    clearNotice();
    session.answered = true;
    // La dirección solo queda en la sesión (para la respuesta y el resumen), no en el historial
    session.results.push({ word: currentWord(), mode, direction: session.direction, ...result });
    return true;
  }

  optionButtons.forEach((button, i) => button.addEventListener('click', async () => {
    if (!session?.options) return;
    const chosen = session.options[i];
    const saved = await record({ correct: chosen.isCorrect, accentOnly: false, typed: null });
    if (!saved) return;
    optionButtons.forEach((other, j) => {
      const option = session.options[j];
      if (!option) return;
      other.disabled = true;
      if (option.isCorrect) {
        other.classList.add('is-correct');
        $('.quiz-option-mark', other).textContent = '✓ Correcta';
      } else if (j === i) {
        other.classList.add('is-wrong');
        $('.quiz-option-mark', other).textContent = '✗ Tu respuesta';
      }
    });
    if (session.direction === 'from-es') showOptionReadings();
    showFeedback();
  }));

  // Al revés: bajo los caracteres de cada opción, su pinyin
  function showOptionReadings() {
    if (!language.reading) return;
    const words = myWords();
    optionButtons.forEach((button, i) => {
      const option = session.options[i];
      const pinyin = option && words.find((w) => w.id === option.wordId)?.fields?.[language.reading.term];
      if (pinyin) $('.quiz-option-text', button).append(textEl('span', pinyin, { className: 'quiz-option-reading', lang: PINYIN_LANG }));
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!session || session.answered) return;
    const typed = input.value;
    if (typed.trim() === '') {
      setInputError('Escribe tu respuesta o pulsa «No lo sé».');
      input.focus();
      return;
    }
    const result = language.checkAnswer(typed, expectedAnswer(currentWord(), session.mode, { language }), { requireAccents: session.requireAccents });
    if (await record({ ...result, typed })) showFeedback();
  });

  $('#quiz-skip').addEventListener('click', async () => {
    if (await record({ correct: false, accentOnly: false, typed: null })) showFeedback();
  });

  // --- Respuesta inmediata ---
  // lang de la respuesta correcta: el significado no lleva; los caracteres, el del idioma; el pinyin, el suyo
  function answerLang(mode, direction) {
    if (mode === 'choice') return direction === 'from-es' ? htmlLang : undefined;
    return language.reading ? PINYIN_LANG : htmlLang;
  }

  // «你好 · nǐ hǎo», cada parte con su lang
  function readingNodes(word) {
    return [
      textEl('span', word.term, { lang: htmlLang }),
      document.createTextNode(' · '),
      textEl('span', word.fields[language.reading.term], { lang: PINYIN_LANG }),
    ];
  }

  function showFeedback() {
    const result = session.results.at(-1);
    const { word, mode, direction } = result;
    form.hidden = true;
    showPromptReading(); // con «después de responder» aparece ahora

    feedback.classList.toggle('is-correct', result.correct);
    const title = $('#quiz-feedback-title');
    title.replaceChildren(textEl('span', result.correct ? '✓ ' : '✗ ', {}), document.createTextNode(feedbackTitle(result, language.formHints)));
    title.firstChild.setAttribute('aria-hidden', 'true');

    const correctAnswer = $('#quiz-correct-answer');
    correctAnswer.textContent = expectedAnswer(word, mode, { language, direction });
    const lang = answerLang(mode, direction);
    if (lang) correctAnswer.setAttribute('lang', lang);
    else correctAnswer.removeAttribute('lang');
    // Lectura (caracteres y pinyin), en todos los modos
    const reading = $('#quiz-reading');
    const hasReading = quizReading(language, word) !== null;
    reading.hidden = !hasReading;
    reading.replaceChildren(...(hasReading ? readingNodes(word) : []));
    $('#quiz-feedback-listen').hidden = mode === 'choice' || voiceReady === false; // en (a) el altavoz está en la tarjeta
    // Al revés, el altavoz de la tarjeta no se vio: aquí se oyen los caracteres
    if (direction === 'from-es') $('#quiz-feedback-listen').hidden = voiceReady === false;

    // En el dictado, la traducción de la respuesta: la de la frase o, con lectura, el significado de la palabra
    const translation = $('#quiz-correct-translation');
    const translationText = mode !== 'dictation' ? '' : language.reading ? word.meaning : word.exampleMeaning || '';
    translation.hidden = !translationText;
    translation.textContent = translationText;

    $('#quiz-typed').hidden = result.typed === null;
    $('#quiz-typed-text').textContent = result.typed ?? '';

    // Ejemplo: la frase y su traducción; en el dictado de frases, la palabra (la frase ya es la respuesta)
    // Con lectura, el dictado es de la palabra (ya está en la lectura): se muestra la frase si existe
    const example = $('#quiz-example');
    const wordInExample = mode === 'dictation' && !language.reading;
    const exampleFr = wordInExample ? word.term : word.exampleTerm;
    const exampleEs = wordInExample ? word.meaning : word.exampleMeaning;
    example.hidden = !exampleFr;
    $('#quiz-example-fr').textContent = exampleFr || '';
    fillReading($('#quiz-example-reading'), exampleReading(language, word));
    $('#quiz-example-es').textContent = exampleEs || '';
    exampleListen.hidden = voiceReady === false;

    const isLast = session.index === session.words.length - 1;
    $('#quiz-next').textContent = isLast ? 'Ver resumen' : 'Siguiente';
    feedback.hidden = false;
    title.focus();
  }

  $('#quiz-next').addEventListener('click', () => {
    if (!session?.answered) return;
    session.index += 1;
    if (session.index >= session.words.length) showSummary();
    else showQuestion();
  });

  // --- Resumen ---
  function failedItem(result) {
    const { word, mode } = result;
    const { question: questionText, answer: answerText, typed } = failedSummary(language, result);
    const withReading = quizReading(language, word) !== null;
    // Con lectura, la pregunta es «你好 · nǐ hǎo» (el mismo texto, con el lang de cada parte)
    const questionNode = withReading
      ? textEl('p', '', { className: 'quiz-failed-q' })
      : textEl('p', questionText, { className: 'quiz-failed-q', lang: mode === 'write' && !language.reading ? undefined : htmlLang });
    if (withReading) questionNode.append(...readingNodes(word));
    const item = document.createElement('li');
    item.append(
      questionNode,
      // Con lectura, la respuesta es el significado (español, sin lang)
      textEl('p', answerText, { lang: !language.reading && mode === 'write' ? htmlLang : undefined }),
    );
    if (typed !== null) item.append(textEl('p', `Escribiste: ${typed}`, { className: 'quiz-failed-typed' }));
    return item;
  }

  function showSummary() {
    const { total, correct, failed } = summarizeQuiz(session.results);
    $('#quiz-summary-title').textContent = `Acertaste ${correct} de ${total}`;
    $('#quiz-summary-none').hidden = failed.length > 0;
    $('#quiz-failed-title').hidden = failed.length === 0;
    $('#quiz-failed').replaceChildren(...failed.map(failedItem));
    session = null;
    showPart('summary');
    $('#quiz-summary-title').focus();
  }

  $('#quiz-again').addEventListener('click', () => {
    renderStart();
    const first = start.querySelector('[data-mode]:not(:disabled)');
    (first ?? accentsBox).focus();
  });

  // --- Voz ---
  promptListen.addEventListener('click', () => session && speakWord(currentWord().term));
  for (const button of voiceButtons.querySelectorAll('[data-rate]')) {
    button.addEventListener('click', () => session && speakWord(dictationText(currentWord(), language), RATES[button.dataset.rate]));
  }
  // Lee exactamente lo que se ve (la frase o, en el dictado de idiomas sin lectura, la palabra)
  exampleListen.addEventListener('click', () => speakWord($('#quiz-example-fr').textContent));
  $('#quiz-feedback-listen').addEventListener('click', () => {
    const result = session?.results.at(-1);
    // Lee la palabra (en el dictado, lo mismo que se dictó)
    if (result) speakWord(result.mode === 'dictation' ? dictationText(result.word, language) : result.word.term);
  });

  // Al entrar en Quiz se vuelve al inicio (las respuestas ya están guardadas)
  window.addEventListener('hashchange', () => {
    if (resolveRoute(location.hash) !== 'quiz') return;
    renderStart();
    if (voiceReady !== true) checkVoice(); // quizá se instaló una voz
  });

  // --- Arranque ---
  renderStart();
  studyStore.watchExternalChanges(window, refreshStart);
  wordStore.watchExternalChanges(window, refreshStart);
  return checkVoice();
}
