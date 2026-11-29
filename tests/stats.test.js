import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROGRESS_DAYS, ACCURACY_DAYS, MASTERED_DAYS,
  studiedDates, anchorDate, streak, dailyCounts, accuracy, dayLabel, chartSummary,
  isCardMastered, wordStates, progressSections,
} from '../js/lib/stats.js';
import { addDays } from '../js/lib/dates.js';
import { newCard, review } from '../js/lib/scheduler.js';
import { french } from '../js/lang/fr.js';
import { languageRegistry } from '../js/lang/index.js';
import { fake } from './helpers/fake-language.js';

// Historiales simulados: hoy = lunes 2026-11-23 salvo que se diga otra cosa
const TODAY = '2026-11-23';
const study = (date, answer = 'good') => ({
  at: `${date}T10:00:00.000Z`, date, cardId: 'w1:fr-es', wordId: 'w1', direction: 'fr-es', answer, algorithm: 'sm2',
});
const quiz = (date, correct = true) => ({
  kind: 'quiz', at: `${date}T11:00:00.000Z`, date, wordId: 'w1', mode: 'choice', correct, accentOnly: false,
});
// Una entrada de Estudiar por día durante n días desde «from»
const run = (from, n) => Array.from({ length: n }, (_, i) => study(addDays(from, i)));
const counts = (history, today = TODAY) => dailyCounts(history, today).map((d) => d.count);

test('constantes del diseño', () => {
  assert.equal(PROGRESS_DAYS, 14);
  assert.equal(ACCURACY_DAYS, 30);
  assert.equal(MASTERED_DAYS, 14);
});

test('P1: sin datos', () => {
  assert.deepEqual(studiedDates([]), []);
  assert.deepEqual(streak([], TODAY), { days: 0, studiedToday: false });
  const days = dailyCounts([], TODAY);
  assert.equal(days.length, 14);
  assert.ok(days.every((d) => d.count === 0));
  assert.equal(days[0].date, '2026-11-10');
  assert.equal(days.at(-1).date, '2026-11-23');
  assert.deepEqual(accuracy([], TODAY), {
    study: { correct: 0, total: 0, percent: null },
    quiz: { correct: 0, total: 0, percent: null },
  });
});

test('P2: un solo día, hoy, con 3 respuestas', () => {
  const history = [study(TODAY), study(TODAY), study(TODAY)];
  assert.deepEqual(streak(history, TODAY), { days: 1, studiedToday: true });
  assert.deepEqual(counts(history), [...Array(13).fill(0), 3]);
});

test('P3: un solo día, ayer: la mañana no rompe la racha', () => {
  assert.deepEqual(streak([study('2026-11-22')], TODAY), { days: 1, studiedToday: false });
});

test('P4: racha de 7 días hasta hoy', () => {
  assert.deepEqual(streak(run('2026-11-17', 7), TODAY), { days: 7, studiedToday: true });
});

test('P5: racha de 7 días hasta ayer', () => {
  assert.deepEqual(streak(run('2026-11-16', 7), TODAY), { days: 7, studiedToday: false });
});

test('P6: racha rota por dos días sin estudiar cuenta solo lo último', () => {
  const history = [...run('2026-11-13', 7), study('2026-11-22'), study(TODAY)];
  assert.equal(streak(history, TODAY).days, 2);
});

test('P7: racha rota: el último estudio fue anteayer', () => {
  assert.deepEqual(streak([study('2026-11-21')], TODAY), { days: 0, studiedToday: false });
});

test('P8: cambio de mes (octubre → noviembre)', () => {
  const today = '2026-11-02';
  const history = ['2026-10-30', '2026-10-31', '2026-11-01', today].map((d) => study(d));
  assert.equal(streak(history, today).days, 4);
  const days = dailyCounts(history, today);
  assert.equal(days[0].date, '2026-10-20');
  const dates = days.map((d) => d.date);
  assert.equal(new Set(dates).size, 14);
  for (let i = 1; i < dates.length; i += 1) assert.equal(dates[i], addDays(dates[i - 1], 1));
  assert.equal(dates[dates.indexOf('2026-10-31') + 1], '2026-11-01');
  assert.deepEqual(counts(history, today), [...Array(10).fill(0), 1, 1, 1, 1]);
});

test('P9: febrero y cambio de año', () => {
  const feb = ['2027-02-27', '2027-02-28', '2027-03-01'].map((d) => study(d));
  assert.equal(streak(feb, '2027-03-01').days, 3);
  const year = ['2026-12-30', '2026-12-31', '2027-01-01'].map((d) => study(d));
  assert.equal(streak(year, '2027-01-01').days, 3);
  assert.deepEqual(counts(year, '2027-01-01').slice(-3), [1, 1, 1]);
});

test('P10: zona horaria: respuestas con fecha de mañana', () => {
  const history = run('2026-11-20', 5); // del 20 al 24
  assert.equal(anchorDate(history, TODAY), '2026-11-24');
  assert.deepEqual(streak(history, TODAY), { days: 5, studiedToday: true });
  assert.equal(dailyCounts(history, TODAY).at(-1).date, '2026-11-24');
});

test('P10b: reloj mal puesto: una fecha a meses en el futuro no mueve el ancla', () => {
  const history = [...run('2026-11-17', 7), quiz('2027-06-01', false)];
  assert.equal(anchorDate(history, TODAY), TODAY);
  assert.equal(streak(history, TODAY).days, 7);
  assert.equal(dailyCounts(history, TODAY).at(-1).date, TODAY);
  assert.deepEqual(accuracy(history, TODAY).quiz, { correct: 0, total: 0, percent: null });
});

test('P11: varias respuestas el mismo día (Estudiar y Quiz) cuentan un solo día', () => {
  const history = [study(TODAY), study(TODAY), quiz(TODAY), quiz(TODAY), quiz(TODAY, false)];
  assert.deepEqual(studiedDates(history), [TODAY]);
  assert.equal(counts(history).at(-1), 5);
  assert.equal(streak(history, TODAY).days, 1);
});

test('P12: entradas sin fecha válida se ignoran', () => {
  const bad = [undefined, '', '23-11-2026', '2026-11-23T10:00'].map((date) => ({ ...study(TODAY), date }));
  const { date, ...noDate } = study(TODAY);
  assert.equal(date, TODAY);
  const history = [...bad, noDate, { ...quiz(TODAY), date: 20261123 }];
  assert.deepEqual(studiedDates(history), []);
  assert.deepEqual(streak(history, TODAY), { days: 0, studiedToday: false });
  assert.deepEqual(counts(history), Array(14).fill(0));
  assert.deepEqual(accuracy(history, TODAY), {
    study: { correct: 0, total: 0, percent: null },
    quiz: { correct: 0, total: 0, percent: null },
  });
});

test('studiedDates: ordenadas de más antigua a más reciente y sin repetir', () => {
  const history = [study('2026-11-20'), study('2026-11-18'), quiz('2026-11-20')];
  assert.deepEqual(studiedDates(history), ['2026-11-18', '2026-11-20']);
});

test('P13: acierto de los últimos 30 días, Estudiar y Quiz por separado', () => {
  const inside = '2026-10-25'; // ancla − 29
  const history = [
    study(inside, 'again'), study(inside, 'hard'), study(inside, 'good'), study(inside, 'easy'),
    study('2026-10-24', 'again'), // fuera de la ventana
    quiz(TODAY, true), quiz(TODAY, false), quiz(TODAY, true),
  ];
  assert.deepEqual(accuracy(history, TODAY), {
    study: { correct: 3, total: 4, percent: 75 },
    quiz: { correct: 2, total: 3, percent: 66 },
  });
});

test('P13: el porcentaje se redondea hacia abajo (nunca 100 % con un fallo)', () => {
  const history = [...Array(199).fill(study(TODAY, 'good')), study(TODAY, 'again')];
  assert.equal(accuracy(history, TODAY).study.percent, 99);
});

test('P14: historial grande (20 000 respuestas en un año)', () => {
  const history = [];
  for (let i = 0; i < 20000; i += 1) {
    const date = addDays(TODAY, -(i % 365));
    history.push(i % 3 === 0 ? quiz(date, i % 2 === 0) : study(date, i % 5 === 0 ? 'again' : 'good'));
  }
  const start = performance.now();
  const result = streak(history, TODAY);
  const days = dailyCounts(history, TODAY);
  accuracy(history, TODAY);
  const elapsed = performance.now() - start;
  assert.equal(result.days, 365);
  const expected = history.filter((e) => e.date >= '2026-11-10').length;
  assert.equal(days.reduce((sum, d) => sum + d.count, 0), expected);
  assert.ok(elapsed < 200, `tardó ${elapsed} ms`);
});

test('dayLabel: «hoy» o la inicial del día de la semana', () => {
  assert.equal(dayLabel('2026-11-23', TODAY), 'hoy');
  assert.equal(dayLabel('2026-11-22', TODAY), 'D');
  assert.equal(dayLabel('2026-11-17', TODAY), 'M');
  assert.equal(dayLabel('2026-11-18', TODAY), 'X');
  assert.equal(dayLabel('2026-11-24', TODAY), 'M');
});

test('chartSummary: resumen del gráfico con singular y plural', () => {
  const days = dailyCounts([], TODAY).map((d, i) => ({ ...d, count: i < 9 ? [20, 20, 20, 20, 20, 20, 20, 10, 6][i] : 0 }));
  assert.equal(chartSummary(days),
    'Respuestas por día en los últimos 14 días: estudiaste 9 de 14 días, 156 respuestas en total.');
  const one = dailyCounts([study(TODAY)], TODAY);
  assert.equal(chartSummary(one),
    'Respuestas por día en los últimos 14 días: estudiaste 1 de 14 días, 1 respuesta en total.');
  assert.equal(chartSummary(dailyCounts([], TODAY)),
    'Respuestas por día en los últimos 14 días: estudiaste 0 de 14 días, 0 respuestas en total.');
});

// ---- Estado de las palabras ----

// Tarjeta estudiada con un intervalo de SM-2 y una caja de Leitner dados
function card(wordId, direction, { interval = 0, box = 1, introducedOn = '2026-11-01' } = {}) {
  const base = newCard(wordId, direction);
  return {
    ...base, introducedOn,
    sm2: { ...base.sm2, reps: 3, interval, due: addDays('2026-11-01', interval) },
    leitner: { box, due: '2026-11-02' },
  };
}
const cardsOf = (...list) => Object.fromEntries(list.map((c) => [c.id, c]));
const word = (id, term, meaning = 'x') => ({ id, lang: 'fr', term, meaning, fields: { gender: null } });

test('M1–M2: SM-2 dominada desde 14 días de intervalo', () => {
  assert.equal(isCardMastered(card('w1', 'fr-es', { interval: 13 }), 'sm2'), false);
  assert.equal(isCardMastered(card('w1', 'fr-es', { interval: 14 }), 'sm2'), true);
});

test('M3: «Otra vez» quita la tarjeta de dominadas (SM-2 y Leitner)', () => {
  const mastered = card('w1', 'fr-es', { interval: 20, box: 5 });
  const failed = review(mastered, 'again', TODAY, `${TODAY}T10:00:00.000Z`);
  assert.equal(isCardMastered(failed, 'sm2'), false);
  assert.equal(isCardMastered(failed, 'leitner'), false);
});

test('M4–M5: Leitner dominada solo en la caja 5 (16 días)', () => {
  assert.equal(isCardMastered(card('w1', 'fr-es', { box: 4 }), 'leitner'), false);
  assert.equal(isCardMastered(card('w1', 'fr-es', { box: 5 }), 'leitner'), true);
});

test('M6: algoritmo desconocido lanza error', () => {
  assert.throws(() => isCardMastered(card('w1', 'fr-es'), 'x'));
});

test('W1: sin palabras', () => {
  assert.deepEqual(wordStates({ words: [], cards: {}, algorithm: 'sm2', language: french }),
    { new: 0, learning: 0, mastered: 0, masteredWords: [] });
});

test('W2: palabra sin tarjetas o con tarjeta sin introducir es nueva', () => {
  const words = [word('w1', 'le chat'), word('w2', 'la maison')];
  const cards = cardsOf(card('w2', 'fr-es', { interval: 20, introducedOn: null }));
  const states = wordStates({ words, cards, algorithm: 'sm2', language: french });
  assert.deepEqual([states.new, states.learning, states.mastered], [2, 0, 0]);
});

test('W3: una dirección dominada y la otra sin estudiar → dominada', () => {
  const words = [word('w1', 'le chat')];
  const states = wordStates({ words, cards: cardsOf(card('w1', 'fr-es', { interval: 20 })), algorithm: 'sm2', language: french });
  assert.deepEqual([states.new, states.learning, states.mastered], [0, 0, 1]);
  assert.deepEqual(states.masteredWords, words);
});

test('W4: una dirección dominada y la otra no → en aprendizaje', () => {
  const cards = cardsOf(card('w1', 'fr-es', { interval: 20 }), card('w1', 'es-fr', { interval: 3 }));
  const states = wordStates({ words: [word('w1', 'le chat')], cards, algorithm: 'sm2', language: french });
  assert.deepEqual([states.new, states.learning, states.mastered], [0, 1, 0]);
  assert.deepEqual(states.masteredWords, []);
});

test('W5: las tarjetas de palabras borradas no cuentan y la suma es el total', () => {
  const words = [word('w1', 'le chat'), word('w2', 'la maison'), word('w3', "l'ami")];
  const cards = cardsOf(card('w1', 'fr-es', { interval: 20 }), card('w2', 'fr-es', { interval: 2 }),
    card('borrada', 'fr-es', { interval: 30 }));
  const states = wordStates({ words, cards, algorithm: 'sm2', language: french });
  assert.deepEqual([states.new, states.learning, states.mastered], [1, 1, 1]);
  assert.equal(states.new + states.learning + states.mastered, words.length);
  assert.deepEqual(states.masteredWords.map((w) => w.id), ['w1']);
});

const FIVE = ['le père', "l'élève", 'la maison', "l'école", "l'enfant"].map((term, i) => word(`w${i}`, term));

test('W6: la lista de dominadas sigue el orden de Vocabulario (sin artículo, con acentos)', () => {
  const cards = cardsOf(...FIVE.map((w) => card(w.id, 'fr-es', { interval: 20, box: 4 })));
  const states = wordStates({ words: FIVE, cards, algorithm: 'sm2', language: french });
  assert.deepEqual(states.masteredWords.map((w) => w.term), ["l'école", "l'élève", "l'enfant", 'la maison', 'le père']);
});

test('W7: con Leitner la misma lista en caja 4 no tiene dominadas', () => {
  const cards = cardsOf(...FIVE.map((w) => card(w.id, 'fr-es', { interval: 20, box: 4 })));
  const states = wordStates({ words: FIVE, cards, algorithm: 'leitner', language: french });
  assert.deepEqual([states.new, states.learning, states.mastered], [0, 5, 0]);
});

// --- Etapa 18: tarjetas de cada idioma ---

test('wordStates cuenta una palabra de otro idioma con sus tarjetas xx-es y es-xx', () => {
  const other = { id: 'x1', lang: 'xx', term: 'uno', meaning: 'uno', fields: {} };
  const learning = cardsOf(card('x1', 'xx-es', { interval: 20 }), card('x1', 'es-xx', { interval: 3 }));
  const one = wordStates({ words: [other], cards: learning, algorithm: 'sm2', language: fake });
  assert.deepEqual([one.new, one.learning, one.mastered], [0, 1, 0]);
  const mastered = cardsOf(card('x1', 'xx-es', { interval: 20 }), card('x1', 'es-xx', { interval: 30 }));
  const two = wordStates({ words: [other], cards: mastered, algorithm: 'sm2', language: fake });
  assert.deepEqual([two.new, two.learning, two.mastered], [0, 0, 1]);
  // Las tarjetas de francés no cuentan para una palabra de otro idioma
  const frCards = wordStates({ words: [other], cards: cardsOf(card('x1', 'fr-es', { interval: 20 })), algorithm: 'sm2', language: fake });
  assert.deepEqual([frCards.new, frCards.learning, frCards.mastered], [1, 0, 0]);
});

test('accuracy con lang cuenta solo ese idioma; sin lang cuenta como francés', () => {
  const history = [
    { date: TODAY, answer: 'good', lang: 'it' },
    { date: TODAY, answer: 'again', lang: 'it' },
    { date: TODAY, kind: 'quiz', correct: true },
    { date: TODAY, kind: 'quiz', correct: true, lang: 'it' },
    { date: TODAY, answer: 'good' },
  ];
  assert.deepEqual(accuracy(history, TODAY, 30, 'it'), {
    study: { correct: 1, total: 2, percent: 50 }, quiz: { correct: 1, total: 1, percent: 100 },
  });
  assert.deepEqual(accuracy(history, TODAY, 30, 'fr'), {
    study: { correct: 1, total: 1, percent: 100 }, quiz: { correct: 1, total: 1, percent: 100 },
  });
  assert.equal(accuracy(history, TODAY).study.total, 3);
});

// Progreso por idioma
const itWord = (id, term) => ({ id, lang: 'it', term, meaning: 'x', fields: { gender: null } });
const sectionsOf = (inUse, extra = {}) => progressSections({
  inUse, words: [], cards: {}, history: [], algorithm: 'sm2', today: TODAY, languages: languageRegistry, ...extra,
});

test('S1: con un solo idioma no hay título', () => {
  const [section, ...rest] = sectionsOf(['fr']);
  assert.equal(rest.length, 0);
  assert.equal(section.code, 'fr');
  assert.equal(section.title, null);
});

test('S2: con dos idiomas, un título por idioma en el orden recibido', () => {
  assert.deepEqual(sectionsOf(['fr', 'it']).map((s) => [s.code, s.title]), [['fr', 'Francés'], ['it', 'Italiano']]);
});

test('S3: estados y dominadas solo cuentan las palabras de cada idioma', () => {
  const words = [word('w1', 'le chat'), itWord('i1', 'il gatto'), itWord('i2', 'la casa')];
  const cards = cardsOf(card('i1', 'it-es', { interval: 20 }));
  const [fr, it] = sectionsOf(['fr', 'it'], { words, cards });
  assert.deepEqual([fr.states.new, fr.states.learning, fr.states.mastered], [1, 0, 0]);
  assert.deepEqual([it.states.new, it.states.learning, it.states.mastered], [1, 0, 1]);
  assert.equal(it.states.masteredWords[0].term, 'il gatto');
});

test('S4: los aciertos de italiano no incluyen respuestas del quiz sin idioma', () => {
  const history = [quiz(TODAY, true), { ...quiz(TODAY, false), lang: 'it' }];
  const [fr, it] = sectionsOf(['fr', 'it'], { history });
  assert.deepEqual(it.rates.quiz, { correct: 0, total: 1, percent: 0 });
  assert.deepEqual(fr.rates.quiz, { correct: 1, total: 1, percent: 100 });
});

test('S5: un idioma que no está en el registro se omite', () => {
  assert.deepEqual(sectionsOf(['fr', 'zz']).map((s) => s.code), ['fr']);
});
