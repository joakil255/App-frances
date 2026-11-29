// Pantalla Vocabulario: lista, búsqueda, ficha, formulario, borrar, importar y exportar.
// Todo texto del usuario se escribe con textContent o value, nunca como HTML.
import { filterWords, categoriesOf, wordsOfLang } from '../lib/words.js';
import { exportJson, exportCsv, exportFileName, readImport, planImport, MAX_IMPORT_BYTES } from '../lib/transfer.js';
import { loadDeck } from '../lib/deck.js';
import { StorageError } from '../lib/storage.js';
import { MESSAGES, storageMessage, joined, importFailed, fileTooLarge, FILE_UNREADABLE } from '../lib/messages.js';
import { RATES } from '../lib/speech.js';
import { playWord } from './voice.js';
import { resolveRoute } from '../lib/router.js';

// El formulario conserva sus nombres (fr, es, …); la palabra usa los del esquema 3
const WORD_KEY = { fr: 'term', es: 'meaning', category: 'category', exampleFr: 'exampleTerm', exampleEs: 'exampleMeaning' };
const FORM_FIELD = { term: 'fr', meaning: 'es', exampleTerm: 'exampleFr', exampleMeaning: 'exampleEs' };

const $ = (selector, root = document) => root.querySelector(selector);

// Crea un elemento con texto (siempre textContent) y atributos
function el(tag, { text, className, attrs = {} } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  for (const child of children) node.append(child);
  return node;
}

// Icono de altavoz en SVG, dibujado con createElementNS (sin HTML)
function speakerIcon() {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const shapes = [
    ['path', { d: 'M3 9v6h4l5 4V5L7 9H3z', fill: 'currentColor' }],
    ['path', { d: 'M15.5 8.5a5 5 0 0 1 0 7', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' }],
    ['path', { d: 'M18 6a8.5 8.5 0 0 1 0 12', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round' }],
  ];
  for (const [tag, attrs] of shapes) {
    const shape = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attrs)) shape.setAttribute(name, value);
    svg.append(shape);
  }
  return svg;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// Textos de Palabras que nombran el idioma (con francés, los mismos de index.html)
export function vocabTexts({ name, deck, termLabel, searchLabel }) {
  const lower = name.toLowerCase();
  return {
    term: termLabel ?? `${name} (con artículo si es sustantivo)`,
    example: `Ejemplo en ${lower} (opcional)`,
    search: searchLabel ?? `Buscar en ${lower} o español`,
    deck: deck ? `Añadir ${deck.name}` : null,
  };
}

// Texto de inicio: el número sale del nombre del mazo («20 palabras A1»); sin mazo no promete ninguno
export function vocabStartText({ deck }) {
  const count = deck?.name.match(/^\d+/)?.[0];
  if (!count) return 'Añade las tuyas para empezar.';
  const level = deck.name.match(/palabras (\S+)$/)?.[1] ?? 'A1';
  return `Empieza con ${count} palabras frecuentes de nivel ${level} o añade las tuyas.`;
}

// Botones de opción de un campo «choice»: los mismos ids de siempre (form-gender-m, …; el valor vacío es «none»)
export function choiceInputs({ key, options }) {
  return options.map(({ value, label }) => ({ id: `form-${key}-${value || 'none'}`, name: key, value, label }));
}

const genderField = (language) => language.formFields.find((field) => field.key === 'gender');
export const hasGenderField = (language) => Boolean(genderField(language));

// Opciones del filtro de género: «Todos» y las del idioma (el valor vacío pasa a «none»)
export function genderFilterOptions(language) {
  const field = genderField(language);
  if (!field) return [];
  return [{ value: 'all', label: 'Todos' }, ...field.options.map(({ value, label }) => ({ value: value || 'none', label }))];
}

// Valor del filtro: sin campo de género el selector está oculto y no debe filtrar
export const genderFilterValue = (language, value) => (hasGenderField(language) ? value : 'all');

// Nombre del género en minúsculas («masculino»); null si el idioma no tiene género
export function genderName(language, gender) {
  const field = genderField(language);
  if (!field) return null;
  return field.options.find((option) => option.value === (gender ?? ''))?.label.toLowerCase() ?? 'sin género';
}

// Lectura (pinyin) de la palabra y del ejemplo; null si el idioma no la tiene o está vacía
export function readingOf(language, word) {
  const value = (key) => (key && word.fields?.[key]) || null;
  return { term: value(language.reading?.term), example: value(language.reading?.example) };
}

// Dónde va un campo del idioma en el formulario: con los del idioma o junto al ejemplo
export const fieldPlacement = (field) => field.placement ?? 'lang';

// Líneas extra de la palabra: un campo de texto con valor (p. ej. el plural alemán); sin los de lectura
export function extraLines(language, word) {
  const reading = Object.values(language.reading ?? {});
  return language.formFields
    .filter((field) => field.kind === 'text' && !reading.includes(field.key) && word.fields?.[field.key])
    .map((field) => ({ label: field.display ?? field.label, value: word.fields[field.key] }));
}

// Texto de la ficha bajo la traducción: «masculino · Comida»
export function wordMeta(language, word) {
  return [genderName(language, word.fields?.gender), word.category].filter(Boolean).join(' · ');
}

// Rellena un párrafo con «Etiqueta: valor» (el valor con el lang del idioma); lo oculta si no hay líneas
export function fillExtraLines(node, lines, htmlLang) {
  node.replaceChildren(...lines.flatMap(({ label, value }, i) => [
    ...(i ? [document.createTextNode(' · ')] : []),
    document.createTextNode(`${label}: `),
    Object.assign(document.createElement('span'), { textContent: value, lang: htmlLang }),
  ]));
  node.hidden = lines.length === 0;
}

// «Se añadirán N palabras a ‹Idioma›»: se dice si el archivo va a otro idioma que el activo
// o si hay más de un idioma en uso (inUse null = aún sin cargar). Solo francés: no se ve.
export function importLangNote({ inUse, fileLang, activeLang, n, target }) {
  if (fileLang === activeLang && !(inUse?.length > 1)) return null;
  return n === 1 ? `Se añadirá 1 palabra a ${target}.` : `Se añadirán ${n} palabras a ${target}.`;
}

// Campo de texto del idioma (p. ej. el plural alemán)
// Los campos de lectura (pinyin) llevan su propio lang; con pista, el input la enlaza antes del error
export const READING_LANG = 'zh-Latn-pinyin';
function textField(field, htmlLang, isReading = false) {
  const describedBy = field.hint ? `hint-${field.key} error-${field.key}` : `error-${field.key}`;
  return el('div', { className: 'field' }, [
    el('label', { text: field.label, attrs: { for: `form-${field.key}` } }),
    el('input', { attrs: {
      type: 'text', id: `form-${field.key}`, name: field.key, lang: isReading ? READING_LANG : htmlLang, autocapitalize: 'none', autocorrect: 'off',
      spellcheck: 'false', autocomplete: 'off', 'aria-describedby': describedBy,
    } }),
    ...(field.hint ? [el('p', { className: 'hint', text: field.hint, attrs: { id: `hint-${field.key}` } })] : []),
    el('p', { className: 'field-error', attrs: { id: `error-${field.key}`, hidden: '' } }),
  ]);
}

// Rellena un párrafo de lectura con textContent; lo oculta si no hay texto
export function fillReading(node, text) {
  node.textContent = text ?? '';
  node.hidden = !text;
}

// Grupo de opciones de un campo del idioma, con el mismo HTML que tenía el género
function choiceFieldset(field) {
  const segmented = el('div', { className: 'segmented' });
  for (const input of choiceInputs(field)) {
    segmented.append(
      el('input', { attrs: { type: 'radio', name: input.name, value: input.value, id: input.id } }),
      el('label', { text: input.label, attrs: { for: input.id } }),
    );
  }
  return el('fieldset', { className: `field ${field.key}-field`, attrs: { 'aria-describedby': `error-${field.key}` } }, [
    el('legend', { text: field.label }),
    segmented,
    el('p', { className: 'field-error', attrs: { id: `error-${field.key}`, hidden: '' } }),
  ]);
}

export function initVocabulary({ store, synth, language, languages, getInUse = () => null, now = () => new Date(), onWordsChanged = () => {} }) {
  const search = $('#vocab-search');
  const categorySelect = $('#vocab-category');
  const genderSelect = $('#vocab-gender');
  const list = $('#vocab-list');
  const count = $('#vocab-count');
  const emptyText = $('#vocab-empty');
  const startBlock = $('#vocab-start');
  const heading = $('#screen-vocabulary h1');
  const notice = $('#vocab-notice');
  const message = $('#vocab-message');
  const dataNotice = $('#data-notice');
  const dataStatus = $('#data-status');
  const fileInput = $('#vocab-file');

  const detail = $('#word-detail');
  const formDialog = $('#word-form');
  const form = $('form', formDialog);
  const deleteDialog = $('#confirm-delete');
  const importDialog = $('#import-summary');
  const replaceDialog = $('#confirm-replace');
  const exportDialog = $('#export-choice');

  let currentWord = null; // palabra abierta en la ficha
  let editingId = null; // null = añadiendo
  let pendingPlan = null; // plan de importación esperando decisión
  let returnFocusTo = null;

  // --- Textos, campos y lang del idioma activo (con francés, todo igual que en index.html) ---
  const texts = vocabTexts(language);
  const langFields = language.formFields.map((field) => field.key);
  const keysAt = (place) => language.formFields.filter((field) => fieldPlacement(field) === place).map((field) => field.key);
  const FORM_FIELDS = ['fr', 'es', ...keysAt('lang'), 'category', 'exampleFr', ...keysAt('example'), 'exampleEs']; // orden de pantalla
  const choiceKeys = language.formFields.filter((field) => field.kind === 'choice').map((field) => field.key);
  const isChoice = (field) => choiceKeys.includes(field);
  $('label[for="form-fr"]', form).textContent = texts.term;
  $('label[for="form-example-fr"]', form).textContent = texts.example;
  $('label[for="vocab-search"]').textContent = texts.search;
  const readingKeys = Object.values(language.reading ?? {});
  const fieldNode = (field) => (field.kind === 'choice' ? choiceFieldset(field) : textField(field, language.htmlLang, readingKeys.includes(field.key)));
  $('#form-lang-fields', form).replaceChildren(...language.formFields.filter((field) => fieldPlacement(field) === 'lang').map(fieldNode));
  $('#form-example-fields', form).replaceChildren(...language.formFields.filter((field) => fieldPlacement(field) === 'example').map(fieldNode));
  genderSelect.closest('.field').hidden = !hasGenderField(language);
  // Opciones del filtro según el idioma; se conserva la elegida si sigue existiendo
  const keptGender = genderSelect.value;
  genderSelect.replaceChildren(...genderFilterOptions(language).map(({ value, label }) => el('option', { text: label, attrs: { value } })));
  if ([...genderSelect.options].some((option) => option.value === keptGender)) genderSelect.value = keptGender;
  for (const id of ['#vocab-deck', '#vocab-start-deck']) $(id).textContent = texts.deck ?? '';
  // Sin mazo: no se ofrece y «Añadir palabra» pasa a ser la acción principal del bloque de inicio
  $('.vocab-start-deck-text', startBlock).textContent = vocabStartText(language);
  if (!language.deck) $('#vocab-start-add').classList.replace('button-secondary', 'button-primary');
  for (const node of [...detail.querySelectorAll(`[lang]:not([lang="${READING_LANG}"])`), ...form.querySelectorAll(`[lang]:not([lang="${READING_LANG}"])`)]) node.setAttribute('lang', language.htmlLang);

  // --- Avisos y mensajes ---
  function showNotice(title, text = '') {
    notice.replaceChildren(el('strong', { text: title }), ...(text ? [el('span', { text: ` ${text}` })] : []));
    notice.hidden = false;
  }
  function clearNotice() {
    notice.hidden = true;
    notice.replaceChildren();
  }
  function say(text) {
    message.textContent = text;
  }
  // Importar y exportar viven en «Datos y copia» (Progreso): sus avisos van allí
  function showDataNotice(title, text = '') {
    dataNotice.replaceChildren(el('strong', { text: title }), ...(text ? [el('span', { text: ` ${text}` })] : []));
    dataNotice.hidden = false;
  }
  function clearDataNotice() {
    dataNotice.hidden = true;
    dataNotice.replaceChildren();
    dataStatus.textContent = '';
  }
  function sayData(text) {
    dataStatus.textContent = text;
  }
  const inDataFold = (node) => Boolean(node?.closest('#data-fold'));
  function storageProblem(error, toData = false) {
    if (!(error instanceof StorageError)) throw error;
    const { title, text } = storageMessage(error);
    (toData ? showDataNotice : showNotice)(title, text);
  }

  // --- Ventanas ---
  function openDialog(dialog, opener = document.activeElement) {
    returnFocusTo = opener;
    dialog.showModal();
  }
  for (const dialog of [detail, formDialog, deleteDialog, importDialog, replaceDialog, exportDialog]) {
    dialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-action="close"]')) dialog.close();
    });
    dialog.addEventListener('close', () => {
      // Si el botón que abrió la ventana ya no se ve (el bloque vacío desapareció), el foco va al título
      let target = search;
      if (returnFocusTo && returnFocusTo.isConnected) target = returnFocusTo.offsetParent === null ? heading : returnFocusTo;
      if (!document.querySelector('dialog[open]')) target.focus();
    });
  }

  // --- Lista ---
  function renderCategories() {
    const categories = categoriesOf(wordsOfLang(store.getWords(), language.code), language);
    const selected = categorySelect.value;
    const options = [el('option', { text: 'Todas', attrs: { value: 'all' } })];
    for (const name of categories) options.push(el('option', { text: name, attrs: { value: name } }));
    options.push(el('option', { text: 'Sin categoría', attrs: { value: '' } }));
    categorySelect.replaceChildren(...options);
    categorySelect.value = selected === '' || categories.includes(selected) ? selected : 'all';

    $('#category-options').replaceChildren(...categories.map((name) => el('option', { attrs: { value: name } })));
  }

  function wordRow(word) {
    const listen = el('button', { className: 'listen-button', attrs: { type: 'button', 'aria-label': `Oír «${word.term}»` } },
      [speakerIcon()]);
    listen.addEventListener('click', () => listenTo(word.term, RATES.normal));

    const meta = el('span', { className: 'word-meta' });
    if (word.category) meta.append(el('span', { text: word.category }));
    if (word.needsReview) meta.append(el('span', { className: 'tag-review', text: 'Revisar' }));

    const reading = readingOf(language, word).term;
    const open = el('button', { className: 'word-open', attrs: { type: 'button' } }, [
      el('span', { className: 'word-text' }, [
        el('span', { className: 'word-fr', text: word.term, attrs: { lang: language.htmlLang } }),
        ...(reading ? [el('span', { className: 'word-reading', text: reading, attrs: { lang: READING_LANG } })] : []),
        el('span', { className: 'word-es', text: word.meaning }),
        meta,
      ]),
      el('span', { className: 'word-chevron', text: '›', attrs: { 'aria-hidden': 'true' } }),
    ]);
    open.addEventListener('click', () => openDetail(word, open));

    return el('li', { className: 'word-row', attrs: { 'data-id': word.id } }, [listen, open]);
  }

  function render() {
    const all = wordsOfLang(store.getWords(), language.code);
    const shown = filterWords(all, { query: search.value, category: categorySelect.value, gender: genderFilterValue(language, genderSelect.value) }, language);
    list.replaceChildren(...shown.map(wordRow));
    count.textContent = `${shown.length} de ${plural(all.length, 'palabra', 'palabras')}`;
    const noWords = all.length === 0;
    // Sin palabras: bloque de inicio con acción; con palabras: el aviso de búsqueda sin resultados
    startBlock.hidden = !noWords;
    emptyText.hidden = noWords || shown.length > 0;
    emptyText.textContent = 'Ninguna palabra coincide con la búsqueda.';
    $('#vocab-add').hidden = noWords;
    $('#vocab-deck').hidden = noWords || !language.deck;
    $('#vocab-start-deck').hidden = !language.deck;
  }

  // Botón de la fila de una palabra (tras volver a dibujar la lista), o null si no se ve
  function rowButton(id) {
    return list.querySelector(`[data-id="${CSS.escape(id)}"] .word-open`);
  }

  search.addEventListener('input', render);
  categorySelect.addEventListener('change', render);
  genderSelect.addEventListener('change', render);

  // --- Voz: en la ficha el aviso va dentro de la ventana; en la lista, arriba ---
  function listenTo(text, rate, target = 'list') {
    const inDetail = target === 'detail';
    return playWord({ synth, text, rate, notice: inDetail ? $('.voice-notice', detail) : notice, language, showAccent: inDetail });
  }

  // --- Ficha ---
  function openDetail(word, opener) {
    currentWord = word;
    $('#detail-fr').textContent = word.term;
    const reading = readingOf(language, word);
    fillReading($('.detail-reading', detail), reading.term);
    fillReading($('.example-reading', detail), word.exampleTerm ? reading.example : null);
    $('.detail-es', detail).textContent = word.meaning;
    $('.detail-meta', detail).replaceChildren(
      el('span', { text: wordMeta(language, word) }),
      ...(word.needsReview ? [el('span', { className: 'tag-review', text: 'Revisar' })] : []),
    );
    fillExtraLines($('.detail-extra', detail), extraLines(language, word), language.htmlLang);
    const example = $('.detail-example', detail);
    example.hidden = !word.exampleTerm;
    $('.example-fr', detail).textContent = word.exampleTerm;
    $('.example-es', detail).textContent = word.exampleMeaning;
    $('.voice-notice', detail).hidden = true;
    openDialog(detail, opener);
  }

  detail.addEventListener('click', (event) => {
    const rateButton = event.target.closest('[data-rate]');
    if (rateButton) listenTo(currentWord.term, RATES[rateButton.dataset.rate], 'detail');
    if (event.target.closest('[data-action="edit"]')) {
      const opener = returnFocusTo;
      detail.close();
      openForm(currentWord, opener);
    }
    if (event.target.closest('[data-action="delete"]')) {
      const opener = returnFocusTo;
      detail.close();
      $('#delete-title').textContent = `¿Borrar «${currentWord.term}»?`;
      openDialog(deleteDialog, opener);
    }
  });

  // --- Borrar ---
  $('[data-action="confirm"]', deleteDialog).addEventListener('click', async () => {
    try {
      await store.deleteWord(currentWord.id);
      clearNotice();
      say(`Se borró «${currentWord.term}».`);
      returnFocusTo = search;
      deleteDialog.close();
      renderCategories();
      render();
    } catch (error) {
      deleteDialog.close();
      storageProblem(error);
    }
  });

  // --- Formulario ---
  function setFieldError(field, text) {
    const error = $(`#error-${field}`);
    error.textContent = text || '';
    error.hidden = !text;
    const inputs = isChoice(field) ? form.querySelectorAll(`input[name="${field}"]`) : [form.elements[field]];
    for (const input of inputs) {
      if (text) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
  }
  function clearFormErrors() {
    for (const field of FORM_FIELDS) setFieldError(field, '');
    $('.form-error', form).hidden = true;
  }

  function openForm(word, opener) {
    editingId = word ? word.id : null;
    $('#form-title').textContent = word ? 'Editar palabra' : 'Añadir palabra';
    form.reset();
    clearFormErrors();
    if (word) {
      for (const [field, key] of Object.entries(WORD_KEY)) form.elements[field].value = word[key] || '';
      form.elements.needsReview.checked = Boolean(word.needsReview);
    }
    for (const key of langFields) {
      const value = word ? word.fields?.[key] ?? '' : '';
      if (!isChoice(key)) {
        form.elements[key].value = value;
        continue;
      }
      const radio = form.querySelector(`input[name="${key}"][value="${CSS.escape(value)}"]`);
      if (radio) radio.checked = true;
    }
    openDialog(formDialog, opener);
    form.elements.fr.focus();
  }

  for (const id of ['#vocab-add', '#vocab-start-add']) {
    $(id).addEventListener('click', (event) => openForm(null, event.currentTarget));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormErrors();
    const input = {
      lang: language.code,
      term: form.elements.fr.value,
      meaning: form.elements.es.value,
      fields: Object.fromEntries(langFields.map((key) => [key, form.elements[key].value])), // los radios dan el valor del marcado
      category: form.elements.category.value,
      exampleTerm: form.elements.exampleFr.value,
      exampleMeaning: form.elements.exampleEs.value,
      needsReview: form.elements.needsReview.checked,
    };
    try {
      const result = await store.saveWord(input, editingId);
      if (!result.ok) {
        // Cada error vuelve a su campo de siempre (term → error-fr, …)
        const errors = Object.fromEntries(Object.entries(result.errors).map(([key, text]) => [FORM_FIELD[key] ?? key, text]));
        for (const [field, text] of Object.entries(errors)) setFieldError(field, text);
        const first = FORM_FIELDS.find((field) => errors[field]);
        const target = isChoice(first) ? form.querySelector(`input[name="${first}"]:checked`) ?? form.querySelector(`input[name="${first}"]`) : form.elements[first];
        target.focus();
        return;
      }
      clearNotice();
      say(`Se guardó «${result.word.term}».`);
      renderCategories();
      render();
      // El foco vuelve a la palabra guardada (si el filtro la oculta, al buscador)
      returnFocusTo = rowButton(result.word.id) || search;
      formDialog.close();
    } catch (error) {
      if (!(error instanceof StorageError)) throw error;
      const formError = $('.form-error', form);
      formError.textContent = joined(storageMessage(error));
      formError.hidden = false;
    }
  });

  // --- Exportar ---
  $('#vocab-export').addEventListener('click', (event) => {
    clearDataNotice();
    openDialog(exportDialog, event.currentTarget);
  });
  exportDialog.addEventListener('click', (event) => {
    const button = event.target.closest('[data-format]');
    if (!button) return;
    const kind = button.dataset.format;
    // Se exporta el idioma activo
    const words = wordsOfLang(store.getWords(), language.code);
    const text = kind === 'json' ? exportJson(words, now(), language) : exportCsv(words, language);
    const type = kind === 'json' ? 'application/json' : 'text/csv;charset=utf-8';
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = el('a', { attrs: { href: url, download: exportFileName(kind, now()) } });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    exportDialog.close();
    sayData(`Se exportaron ${plural(words.length, 'palabra', 'palabras')} en ${kind.toUpperCase()}.`);
  });

  // --- Importar ---
  $('#vocab-import').addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    clearDataNotice();
    if (file.size > MAX_IMPORT_BYTES) {
      const { title, text } = fileTooLarge(2);
      showDataNotice(title, text);
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      const { title, text: reason } = importFailed(file.name, FILE_UNREADABLE);
      showDataNotice(title, reason);
      return;
    }
    const read = readImport(text, file.name, { activeLang: language.code, languages });
    if (read.fatal) {
      const { title, text } = importFailed(file.name, read.fatal);
      showDataNotice(title, text);
      return;
    }
    pendingPlan = planImport(read.rows, store.getWords(), languages.get(read.lang));
    showImportSummary(file.name, read, pendingPlan, $('#vocab-import'));
  });

  // Mazo A1: el mismo resumen que al importar un archivo (no cambia nada hasta confirmar)
  async function openDeck(deckButton) {
    if (deckButton.disabled) return;
    deckButton.disabled = true; // evita abrir dos veces la ventana con un doble toque
    clearNotice();
    try {
      const read = await loadDeck(window.fetch.bind(window), { url: language.deck.url, activeLang: language.code, languages });
      if (read.fatal) {
        showNotice(read.fatal);
        return;
      }
      pendingPlan = planImport(read.rows, store.getWords(), languages.get(read.lang));
      showImportSummary(language.deck.name, read, pendingPlan, deckButton);
    } finally {
      deckButton.disabled = false;
    }
  }
  for (const id of ['#vocab-deck', '#vocab-start-deck']) {
    $(id).addEventListener('click', (event) => openDeck(event.currentTarget));
  }

  // «source» es el botón que abrió la ventana: el foco vuelve a él al cerrarla
  let importSource = null;
  // A qué idioma van las palabras: se dice si va a otro idioma o si hay más de un idioma en uso
  const importLang = el('p', { className: 'import-lang', attrs: { hidden: '' } });
  $('.import-counts', importDialog).after(importLang);
  function showImportSummary(fileName, { ignoredColumns, lang }, plan, source) {
    importSource = source;
    const { newWords, duplicates, invalid } = plan;
    $('#import-title').textContent = `Revisión de «${fileName}»`;
    $('.import-counts', importDialog).replaceChildren(
      el('li', { text: `${plural(newWords.length, 'palabra nueva', 'palabras nuevas')} para importar` }),
      el('li', { text: `${plural(duplicates.length, 'ya existe', 'ya existen')} en tu lista` }),
      el('li', { text: `${plural(invalid.length, 'fila con errores', 'filas con errores')}` }),
    );
    const note = importLangNote({ inUse: getInUse(), fileLang: lang, activeLang: language.code, n: newWords.length, target: languages.get(lang).name });
    importLang.textContent = note ?? '';
    importLang.hidden = note === null;
    const ignored = $('.import-ignored', importDialog);
    ignored.hidden = ignoredColumns.length === 0;
    ignored.textContent = `Columnas que no se usan: ${ignoredColumns.join(', ')}.`;
    $('.import-invalid', importDialog).hidden = invalid.length === 0;
    $('.import-reasons', importDialog).replaceChildren(
      ...invalid.map(({ row, reasons }) => el('li', { text: `Fila ${row}: ${reasons.join(' ')}` })),
    );
    const importButton = $('[data-action="import"]', importDialog);
    importButton.hidden = newWords.length === 0;
    importButton.textContent = `Importar ${plural(newWords.length, 'nueva', 'nuevas')}`;
    $('[data-action="replace"]', importDialog).hidden = duplicates.length === 0;
    openDialog(importDialog, source);
  }

  async function runImport(replaceDuplicates, dialog) {
    // El destino de los mensajes depende de dónde se pulsó: «Datos y copia» o el mazo de Palabras
    const toData = inDataFold(importSource);
    const report = toData ? sayData : say;
    try {
      const { added, replaced } = await store.applyImport(pendingPlan, { replaceDuplicates });
      report(replaced > 0
        ? `Se importaron ${plural(added, 'palabra nueva', 'palabras nuevas')} y se reemplazaron ${replaced}.`
        : `Se importaron ${plural(added, 'palabra nueva', 'palabras nuevas')}.`);
      returnFocusTo = importSource;
      dialog.close();
      renderCategories();
      render();
      onWordsChanged();
    } catch (error) {
      dialog.close();
      storageProblem(error, toData);
    } finally {
      pendingPlan = null;
    }
  }

  importDialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="import"]')) runImport(false, importDialog);
    if (event.target.closest('[data-action="replace"]')) {
      const n = pendingPlan.duplicates.length;
      $('#replace-title').textContent = `¿Reemplazar ${plural(n, 'palabra', 'palabras')}?`;
      $('.replace-text', replaceDialog).textContent = `Se sobrescribirán ${n === 1 ? 'la palabra' : `las ${n} palabras`} de tu lista `
        + `con los datos del archivo, y se añadirán ${plural(pendingPlan.newWords.length, 'nueva', 'nuevas')}. No se puede deshacer.`;
      importDialog.close();
      openDialog(replaceDialog, importSource);
    }
  });
  $('[data-action="confirm"]', replaceDialog).addEventListener('click', () => runImport(true, replaceDialog));

  // --- Arranque ---
  async function start() {
    try {
      const { corruptBackupKey, migrationError } = await store.load();
      if (corruptBackupKey) {
        showNotice(MESSAGES.corruptWords.title, MESSAGES.corruptWords.text);
      }
      // No se pudo guardar la migración: las palabras siguen en memoria; se avisa del almacenamiento
      if (migrationError) storageProblem(migrationError);
    } catch (error) {
      storageProblem(error);
    }
    renderCategories();
    render();
    // Cambios guardados desde otra copia de la app: se vuelve a dibujar con la lista actual
    store.watchExternalChanges(window, () => {
      renderCategories();
      render();
    });
    // Al entrar en Vocabulario se vuelve a dibujar: Conversar puede haber guardado palabras
    window.addEventListener('hashchange', () => {
      if (resolveRoute(location.hash) !== 'vocabulary') return;
      renderCategories();
      render();
    });
  }

  return start();
}
