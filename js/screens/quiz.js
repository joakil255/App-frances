// Pantalla Quiz: elegir modo, preguntas con respuesta inmediata y resumen.
// Es práctica: guarda cada respuesta en el historial, pero no cambia las tarjetas de Estudiar.
// Todo texto del usuario va con textContent.
import { wordsOfLang } from '../lib/words.js';
import { resolveRoute } from '../lib/router.js';
import { StorageError } from '../lib/storage.js';
import { storageMessage } from '../lib/messages.js';
import { RATES } from '../lib/speech.js';
import { localDate } from '../lib/dates.js';
import { MODES, modeStatus, pickQuizWords, buildChoiceOptions, expectedAnswer, summarizeQuiz } from '../lib/quiz.js';
import { playWord, hasVoice } from './voice.js';

const $ = (selector, root = document) => root.querySelector(selector);

// Caracteres y pinyin de la palabra («你好 · nǐ hǎo»); null si el idioma no tiene lectura o falta el pinyin
export function quizReading(language, word) {
  if (!language.reading) return null;
  const reading = word.fields?.[language.reading.term];
  return reading ? `${word.term} · ${reading}` : null;
}

// Textos del quiz que nombran el idioma (con francés, los mismos de index.html)
export function quizTexts({ name, exactLabel, exactHelp }) {
  const lower = name.toLowerCase();
  return {
    prompt: { choice: name, write: 'Español', dictation: 'Dictado' },
    answer: { write: `Escribe en ${lower} (con artículo)`, dictation: 'Escribe lo que oyes' },
    modes: {
      choice: `Ves una palabra en ${lower} y eliges su traducción.`,
      writeName: `Escribir en ${lower}`,
      write: `Ves la palabra en español y la escribes en ${lower}, con su artículo.`,
      dictation: `Oyes una frase en ${lower} y la escribes.`,
    },
    listen: `Oír en ${lower}`,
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

function textEl(tag, text, { className, lang } = {}) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  if (lang) node.setAttribute('lang', lang);
  return node;
}

export function initQuiz({ wordStore, studyStore, synth, language, now = () => new Date(), random = Math.random }) {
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
  const optionsBox = $('#quiz-options');
  const optionButtons = [...optionsBox.querySelectorAll('.quiz-option')];
  const form = $('#quiz-answer-form');
  const input = $('#quiz-answer');
  const inputError = $('#quiz-answer-error');
  const feedback = $('#quiz-feedback');
  const texts = quizTexts(language);
  const { htmlLang } = language;
  // La casilla de acentos solo tiene sentido si hay modos de escribir
  const hasWriting = (language.quizModes ?? MODES).some((mode) => mode !== 'choice');

  // Textos y lang del idioma activo
  const modeButton = (mode) => $(`[data-mode="${mode}"]`, start);
  $('.quiz-mode-text', modeButton('choice')).textContent = texts.modes.choice;
  $('.quiz-mode-name', modeButton('write')).textContent = texts.modes.writeName;
  $('.quiz-mode-text', modeButton('write')).textContent = texts.modes.write;
  $('.quiz-mode-text', modeButton('dictation')).textContent = texts.modes.dictation;
  for (const button of [promptListen, $('#quiz-feedback-listen')]) button.setAttribute('aria-label', texts.listen);
  $('label[for=quiz-require-accents]').textContent = texts.exactLabel;
  $('#quiz-accents-help').textContent = texts.exactHelp;
  for (const node of question.querySelectorAll('[lang]')) node.setAttribute('lang', htmlLang);

  // null fuera de un quiz; si no: { mode, words, index, results, requireAccents, options, answered }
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
      modes: language.quizModes, languageName: language.name });
    for (const mode of MODES) {
      const button = $(`[data-mode="${mode}"]`, start);
      const reason = $(`#quiz-mode-${mode}-reason`);
      button.disabled = !status[mode].available;
      reason.textContent = status[mode].reason ?? '';
      reason.hidden = status[mode].available;
    }
    accentsBox.closest('.field').hidden = !hasWriting || noWords;
    $('#quiz-accents-help').hidden = !hasWriting || noWords;
    accentsBox.checked = studyStore.getState().settings.requireAccents;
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
    const words = pickQuizWords({ words: myWords(), cards: studyStore.getState().cards, mode, random });
    if (words.length === 0) return;
    clearNotice();
    session = {
      mode, words, index: 0, results: [], requireAccents: studyStore.getState().settings.requireAccents,
      options: null, answered: false,
    };
    showQuestion();
  }

  const currentWord = () => session.words[session.index];
  const speakWord = (text, rate = RATES.normal) => playWord({ synth, text, rate, notice, language });

  function showQuestion() {
    const { mode, words, index } = session;
    const word = currentWord();
    session.answered = false;
    session.options = null;
    $('#quiz-progress').textContent = `Pregunta ${index + 1} de ${words.length}`;
    $('#quiz-bar-fill').style.width = `${(index / words.length) * 100}%`;

    $('#quiz-prompt-label').textContent = texts.prompt[mode];
    prompt.hidden = mode === 'dictation';
    prompt.textContent = mode === 'choice' ? word.term : mode === 'write' ? word.meaning : '';
    if (mode === 'choice') prompt.setAttribute('lang', htmlLang);
    else prompt.removeAttribute('lang');
    // Sin voz del idioma no hay botón de escuchar (nunca lee con la voz de otro idioma)
    promptListen.hidden = mode !== 'choice' || voiceReady === false;
    voiceButtons.hidden = mode !== 'dictation';

    optionsBox.hidden = mode !== 'choice';
    if (mode === 'choice') {
      session.options = buildChoiceOptions({ word, words: myWords(), random });
      optionButtons.forEach((button, i) => {
        $('.quiz-option-text', button).textContent = session.options[i].text;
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
    if (mode === 'dictation') speakWord(word.exampleTerm);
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
    session.results.push({ word: currentWord(), mode, ...result });
    return true;
  }

  optionButtons.forEach((button, i) => button.addEventListener('click', async () => {
    if (!session?.options) return;
    const chosen = session.options[i];
    const saved = await record({ correct: chosen.isCorrect, accentOnly: false, typed: null });
    if (!saved) return;
    optionButtons.forEach((other, j) => {
      const option = session.options[j];
      other.disabled = true;
      if (option.isCorrect) {
        other.classList.add('is-correct');
        $('.quiz-option-mark', other).textContent = '✓ Correcta';
      } else if (j === i) {
        other.classList.add('is-wrong');
        $('.quiz-option-mark', other).textContent = '✗ Tu respuesta';
      }
    });
    showFeedback();
  }));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!session || session.answered) return;
    const typed = input.value;
    if (typed.trim() === '') {
      setInputError('Escribe tu respuesta o pulsa «No lo sé».');
      input.focus();
      return;
    }
    const result = language.checkAnswer(typed, expectedAnswer(currentWord(), session.mode), { requireAccents: session.requireAccents });
    if (await record({ ...result, typed })) showFeedback();
  });

  $('#quiz-skip').addEventListener('click', async () => {
    if (await record({ correct: false, accentOnly: false, typed: null })) showFeedback();
  });

  // --- Respuesta inmediata ---
  function showFeedback() {
    const result = session.results.at(-1);
    const { word, mode } = result;
    form.hidden = true;

    feedback.classList.toggle('is-correct', result.correct);
    const title = $('#quiz-feedback-title');
    title.replaceChildren(textEl('span', result.correct ? '✓ ' : '✗ ', {}), document.createTextNode(feedbackTitle(result, language.formHints)));
    title.firstChild.setAttribute('aria-hidden', 'true');

    const correctAnswer = $('#quiz-correct-answer');
    correctAnswer.textContent = expectedAnswer(word, mode);
    if (mode === 'choice') correctAnswer.removeAttribute('lang');
    else correctAnswer.setAttribute('lang', htmlLang);
    // Lectura (caracteres y pinyin), solo al responder en «Elegir»
    const reading = $('#quiz-reading');
    const pinyin = mode === 'choice' && quizReading(language, word) !== null ? word.fields[language.reading.term] : null;
    reading.hidden = pinyin === null;
    if (pinyin === null) reading.replaceChildren();
    else {
      reading.replaceChildren(
        textEl('span', word.term, { lang: htmlLang }),
        document.createTextNode(' · '),
        textEl('span', pinyin, { lang: 'zh-Latn-pinyin' }),
      );
    }
    $('#quiz-feedback-listen').hidden = mode === 'choice' || voiceReady === false; // en (a) el altavoz está en la tarjeta

    const translation = $('#quiz-correct-translation');
    translation.hidden = mode !== 'dictation' || !word.exampleMeaning;
    translation.textContent = mode === 'dictation' ? word.exampleMeaning || '' : '';

    $('#quiz-typed').hidden = result.typed === null;
    $('#quiz-typed-text').textContent = result.typed ?? '';

    // Ejemplo: la frase y su traducción; en el dictado, la palabra (la frase ya es la respuesta)
    const example = $('#quiz-example');
    const exampleFr = mode === 'dictation' ? word.term : word.exampleTerm;
    const exampleEs = mode === 'dictation' ? word.meaning : word.exampleMeaning;
    example.hidden = !exampleFr;
    $('#quiz-example-fr').textContent = exampleFr || '';
    $('#quiz-example-es').textContent = exampleEs || '';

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
  function failedItem({ word, mode, typed }) {
    const questionText = { choice: word.term, write: word.meaning, dictation: word.exampleTerm }[mode];
    const answerText = { choice: word.meaning, write: word.term, dictation: word.exampleMeaning || word.term }[mode];
    const item = document.createElement('li');
    item.append(
      textEl('p', questionText, { className: 'quiz-failed-q', lang: mode === 'write' ? undefined : htmlLang }),
      textEl('p', answerText, { lang: mode === 'write' ? htmlLang : undefined }),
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
    button.addEventListener('click', () => session && speakWord(currentWord().exampleTerm, RATES[button.dataset.rate]));
  }
  $('#quiz-feedback-listen').addEventListener('click', () => {
    const result = session?.results.at(-1);
    if (result) speakWord(expectedAnswer(result.word, result.mode));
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
