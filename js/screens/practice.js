// Practica: las cifras de las baldosas (palabras, lo que toca estudiar hoy e historias).
// Todo se pinta con textContent. Usa la misma cola que Estudiar para que las cifras coincidan.
import { wordsOfLang } from '../lib/words.js';
import { buildQueue } from '../lib/queue.js';
import { localDate } from '../lib/dates.js';
import { practiceCounts } from '../lib/practice.js';
import { FRENCH_ONLY_NOTE } from './french-only.js';

const $ = (selector) => document.querySelector(selector);

export function initPractice({ wordStore, studyStore, textStore, language, now = () => new Date() }) {
  const words = $('#practice-words');
  const study = $('#practice-study');
  const reader = $('#practice-reader');
  const chat = $('#practice-chat');

  // Con otro idioma, Leer y Conversar no se pueden abrir: sin enlace, con borde discontinuo y la nota escrita
  if (language.code !== 'fr') {
    for (const count of [reader, chat]) {
      const tile = count.closest('a');
      tile.removeAttribute('href');
      tile.setAttribute('aria-disabled', 'true');
      tile.classList.add('practice-tile-off');
      count.textContent = FRENCH_ONLY_NOTE;
    }
  }

  function refresh() {
    const all = wordsOfLang(wordStore.getWords(), language.code);
    const { cards, settings } = studyStore.getState();
    const queue = buildQueue({ words: all, cards, settings, today: localDate(now()), lang: language.code });
    const counts = practiceCounts({
      wordCount: all.length,
      dueCount: queue.filter((item) => !item.isNew).length,
      newCount: queue.filter((item) => item.isNew).length,
      textCount: textStore.getTexts().length,
    });
    words.textContent = counts.words;
    study.textContent = counts.study;
    if (language.code === 'fr') reader.textContent = counts.reader;
  }

  return { refresh };
}
