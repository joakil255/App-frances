// Sección de Progreso de un idioma: estados, palabras dominadas y acierto del quiz.
// Recibe un «doc» (document o uno de pruebas) y todo texto va con textContent.
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const EMPTY_RATE = {
  study: 'Todavía no estudiaste en los últimos 30 días.',
  quiz: 'Todavía no hiciste ningún quiz en los últimos 30 días.',
};
export const RATE_DETAIL = {
  study: 'de acierto en Estudiar (30 días)',
  quiz: 'de acierto en los últimos 30 días.',
};

function masteredItem(doc, word) {
  const item = doc.createElement('li');
  const fr = doc.createElement('span');
  fr.className = 'progress-mastered-fr';
  fr.lang = word.lang;
  fr.textContent = word.term;
  const es = doc.createElement('span');
  es.className = 'progress-mastered-es';
  es.textContent = word.meaning;
  item.append(fr, es);
  return item;
}

function element(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Estados, dominadas y (con varios idiomas) acierto del quiz de un idioma
// openLangs: códigos cuya lista de dominadas estaba abierta, para no cerrarla al repintar
export function languageSection(doc, { code, title, states, rates }, total, showQuiz, openLangs = new Set()) {
  const box = element(doc, 'div');
  if (title) box.append(element(doc, 'h3', 'progress-language', title));
  if (total === 0) {
    const link = element(doc, 'a', 'button button-secondary', 'Ir a Palabras');
    if (!title) link.id = 'progress-words-go'; // con subtítulo habría ids repetidos
    link.href = '#/vocabulario';
    const row = element(doc, 'p', 'progress-words-go-row');
    row.append(link);
    box.append(element(doc, 'p', 'progress-words-empty', 'Añade palabras en Palabras para empezar.'), row);
  } else {
    const bar = element(doc, 'div', 'progress-states-bar');
    bar.setAttribute('aria-hidden', 'true');
    const list = element(doc, 'ul', 'progress-states');
    const labels = {
      new: plural(states.new, 'nueva', 'nuevas'),
      learning: `${states.learning} en aprendizaje`,
      mastered: plural(states.mastered, 'dominada', 'dominadas'),
    };
    for (const name of ['new', 'learning', 'mastered']) {
      const segment = element(doc, 'span', `progress-state-${name}`);
      segment.style.flexBasis = `${(states[name] * 100) / total}%`;
      segment.hidden = states[name] === 0;
      bar.append(segment);
      const swatch = element(doc, 'span', `progress-swatch progress-state-${name}`);
      swatch.setAttribute('aria-hidden', 'true');
      const item = element(doc, 'li');
      item.append(swatch, element(doc, 'span', '', labels[name]));
      list.append(item);
    }
    box.append(bar, list);
    const count = states.mastered;
    if (count > 0) {
      const details = element(doc, 'details', 'progress-details');
      details.setAttribute('data-lang', code);
      details.open = openLangs.has(code);
      details.append(element(doc, 'summary', '', count === 1 ? 'Ver la palabra dominada' : `Ver las ${count} palabras dominadas`));
      const items = element(doc, 'ul', 'progress-mastered-list');
      items.append(...states.masteredWords.map((word) => masteredItem(doc, word)));
      details.append(items);
      box.append(details);
    } else {
      box.append(element(doc, 'p', 'hint', 'Cuando repases una palabra y su próximo repaso quede a 14 días o más, aparecerá aquí.'));
    }
  }
  if (showQuiz) {
    const { percent } = rates.quiz;
    box.append(element(doc, 'p', 'hint', percent === null ? EMPTY_RATE.quiz : `En el Quiz, ${percent}\u00A0% ${RATE_DETAIL.quiz}`));
  }
  return box;
}

