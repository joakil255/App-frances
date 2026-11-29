// Cola diaria de repaso: primero las vencidas, después las nuevas hasta el límite
// y al final las falladas hoy («Otra vez»), para no repetirlas enseguida.
// Cada cola es de un idioma (lang): solo sus palabras, en la dirección que sale del ajuste.
import { cardIdOf, dueOf, directionOf } from './scheduler.js';

const item = (wordId, direction, isNew) => ({ cardId: cardIdOf(wordId, direction), wordId, direction, isNew });

// ¿Su última respuesta fue «Otra vez» en este día? Solo «Otra vez» deja el intervalo
// de SM-2 en 0, y fija la fecha al día de la respuesta. Cada repaso actualiza los dos
// algoritmos, así que sirve también con Leitner.
const failedOn = (card, today) => card.sm2.interval === 0 && card.sm2.due === today;

// Tarjetas ya estudiadas de palabras que existen, vencidas hasta «date», ordenadas
// por fecha y, a igual fecha, por último repaso (las falladas hace poco al final)
function dueCards({ words, cards, algorithm, direction, date }) {
  const due = [];
  for (const word of words) {
    const card = cards[cardIdOf(word.id, direction)];
    const cardDue = card ? dueOf(card, algorithm) : null;
    if (cardDue !== null && cardDue <= date) due.push({ card, due: cardDue });
  }
  const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  due.sort((a, b) => byText(a.due, b.due) || byText(a.card.lastReviewedAt ?? '', b.card.lastReviewedAt ?? ''));
  return due.map(({ card }) => card);
}

// Palabras del idioma y dirección de sus tarjetas
const scopeOf = ({ words, settings, lang }) => ({
  words: words.filter((word) => word.lang === lang),
  direction: directionOf(lang, settings.direction),
});

export function buildQueue({ words: allWords, cards, settings, today, lang }) {
  const { words, direction } = scopeOf({ words: allWords, settings, lang });
  const { newPerDay } = settings;
  const due = dueCards({ words, cards, algorithm: settings.algorithm, direction, date: today });
  const queue = due.filter((card) => !failedOn(card, today)).map((card) => item(card.wordId, direction, false));

  // Las nuevas presentadas hoy (en esta dirección, que lleva el idioma) gastan el límite diario
  const introducedToday = Object.values(cards)
    .filter((card) => card.direction === direction && card.introducedOn === today).length;
  let room = Math.max(0, newPerDay - introducedToday);
  for (const word of words) {
    if (room === 0) break;
    if (!cards[cardIdOf(word.id, direction)]) {
      queue.push(item(word.id, direction, true));
      room -= 1;
    }
  }
  // Las falladas hoy, en el orden en que se fallaron
  for (const card of due.filter((c) => failedOn(c, today))) queue.push(item(card.wordId, direction, false));
  return queue;
}

// Cuántos repasos (no nuevas) vencen hasta «date» (por ejemplo, mañana)
export function countDueOn({ words: allWords, cards, settings, date, lang }) {
  const { words, direction } = scopeOf({ words: allWords, settings, lang });
  return dueCards({ words, cards, algorithm: settings.algorithm, direction, date }).length;
}
