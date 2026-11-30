import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCREENS } from '../js/lib/router.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// Todo lo que hay desde <section id="screen-ID"> hasta la siguiente pantalla (o </main>)
function sectionOf(id) {
  const start = html.indexOf(`<section id="screen-${id}"`);
  assert.ok(start >= 0, `falta screen-${id}`);
  const next = html.indexOf('<section id="screen-', start + 1);
  return html.slice(start, next === -1 ? html.indexOf('</main>') : next);
}

test('la navegación va después de <main> y tiene los tres destinos', () => {
  assert.ok(html.indexOf('<nav aria-label="Principal"') > html.indexOf('</main>'));
  assert.ok(!html.includes('Saltar al contenido'));
  assert.match(html, /<main [^>]*id="main"/);
  const nav = html.match(/<nav aria-label="Principal"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['#/aprende', '#/practica', '#/progreso']);
  for (const t of ['Aprende', 'Practica', 'Progreso']) assert.match(nav, new RegExp(`<span class="nav-label">${t}</span>`));
});

test('Practica enlaza las cinco pantallas de práctica, agrupadas por habilidad', () => {
  const practice = sectionOf('practice');
  assert.deepEqual([...practice.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]), ['Vocabulario', 'Leer y escuchar', 'Hablar']);
  for (const href of ['#/vocabulario', '#/estudiar', '#/quiz', '#/leer', '#/conversar']) assert.ok(practice.includes(`href="${href}"`), href);
  for (const id of ['practice-words', 'practice-study', 'practice-reader']) assert.match(practice, new RegExp(`id="${id}"`));
  assert.ok(practice.includes('3 modos: opción múltiple, escribir y dictado'));
  assert.ok(practice.includes('Necesita conexión a internet'));
});

test('cada pantalla de práctica tiene un enlace visible para volver a Practica', () => {
  for (const id of ['vocabulary', 'study', 'quiz', 'chat', 'reader']) {
    const section = sectionOf(id);
    assert.match(section, /<p class="back-link"><a class="text-link" href="#\/practica"><span aria-hidden="true">‹<\/span> Practica<\/a><\/p>/, id);
  }
});

test('cada pantalla tiene su sección con título enfocable', () => {
  for (const screen of SCREENS) {
    const section = html.match(new RegExp(`<section id="screen-${screen.id}"[^>]*>([\\s\\S]*?)</section>`));
    assert.ok(section, `falta section screen-${screen.id}`);
    assert.match(section[1], new RegExp(`<h1 [^>]*tabindex="-1"[^>]*>[\\s\\S]*${screen.title}[\\s\\S]*</h1>`));
  }
});

test('carga la app como módulo y enlaza el icono', () => {
  assert.ok(html.includes('<script type="module" src="js/app.js"></script>'));
  assert.ok(html.includes('<link rel="icon" href="icons/icon.svg" type="image/svg+xml">'));
});

test('tiene el aviso de versión nueva, oculto y anunciable', () => {
  const region = html.match(/<div class="update" role="status">([\s\S]*?)<\/div>\s*<\/div>/);
  assert.ok(region, 'falta <div class="update" role="status">');
  assert.match(region[1], /<div class="update-banner" hidden>/);
  assert.match(region[1], /Hay una versión nueva de la app\./);
  assert.match(region[1], /<button type="button" class="update-button">Actualizar<\/button>/);
});

test('declara theme-color para tema claro y oscuro', () => {
  assert.ok(html.includes('<meta name="theme-color" content="#233A7A" media="(prefers-color-scheme: light)">'));
  assert.ok(html.includes('<meta name="theme-color" content="#1A2B5C" media="(prefers-color-scheme: dark)">'));
});

// --- Pantalla Vocabulario (Etapa 2) ---
const vocab = html.match(/<section id="screen-vocabulary"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
const dialogOf = (id) => html.match(new RegExp(`<dialog id="${id}"[^>]*>([\\s\\S]*?)</dialog>`))?.[1];
const hasLabelFor = (id) => new RegExp(`<label for="${id}"[^>]*>[^<]+</label>`).test(html);

test('Vocabulario tiene buscador y filtros con etiqueta', () => {
  assert.match(vocab, /<input type="search" id="vocab-search"/);
  for (const id of ['vocab-search', 'vocab-category', 'vocab-gender']) assert.ok(hasLabelFor(id), `falta label de ${id}`);
  assert.match(vocab, /<select id="vocab-category"/);
  assert.match(vocab, /<select id="vocab-gender"[\s\S]*value="m"[\s\S]*value="f"[\s\S]*value="none"/);
});

test('Vocabulario anuncia el contador y tiene la lista', () => {
  assert.match(vocab, /<p id="vocab-count"[^>]*role="status"/);
  assert.match(vocab, /<ul id="vocab-list"/);
  assert.match(vocab, /id="vocab-notice"[^>]*role="alert"/);
});

test('existen las ventanas de la pantalla Vocabulario', () => {
  for (const id of ['word-detail', 'word-form', 'confirm-delete', 'import-summary', 'confirm-replace', 'export-choice']) {
    assert.ok(dialogOf(id) !== undefined, `falta <dialog id="${id}">`);
  }
});

test('el formulario tiene campos con etiqueta y un contenedor para los campos propios del idioma', () => {
  const form = dialogOf('word-form');
  for (const id of ['form-fr', 'form-es', 'form-category', 'form-example-fr', 'form-example-es']) {
    assert.match(form, new RegExp(`id="${id}"`), `falta ${id}`);
    assert.ok(hasLabelFor(id), `falta label de ${id}`);
  }
  // Etapa 18: el género (o los campos del idioma) se dibuja desde formFields, donde estaba el grupo de género
  assert.match(form, /id="error-es" hidden><\/p>\s*<\/div>\s*<div id="form-lang-fields"><\/div>\s*<div class="field">\s*<label for="form-category">/);
  assert.ok(!form.includes('name="gender"'), 'el género ya no va fijo en el HTML');
  assert.match(form, /<datalist id="category-options">/);
});

// --- Pantalla Estudiar (Etapa 3) ---
const study = html.match(/<section id="screen-study"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
// Contenido de un elemento con ese id (hasta su etiqueta de cierre del mismo tipo, sin anidar el mismo tipo)
const elementById = (source, tag, id) => source.match(new RegExp(`<${tag} [^>]*id="${id}"[^>]*>([\\s\\S]*?)</${tag}>`))?.[1];

test('Estudiar tiene el resumen del día con sus botones', () => {
  assert.match(study, /id="study-due"/);
  assert.match(study, /id="study-new"/);
  assert.match(study, /<button type="button"[^>]*id="study-start"[^>]*>Empezar<\/button>/);
  assert.match(study, /<button type="button"[^>]*id="study-settings-open"[^>]*>Ajustes del estudio<\/button>/);
});

test('Estudiar: la línea del modo y la fila de botones tienen id para ocultarse sin palabras', () => {
  assert.match(study, /<p id="study-mode"/);
  const row = elementById(study, 'div', 'study-actions');
  assert.ok(row, 'falta la fila #study-actions');
  assert.match(row, /id="study-start"/);
  assert.match(row, /id="study-settings-open"/);
});

test('Estudiar tiene la tarjeta con anverso, reverso y botón de altavoz', () => {
  const card = study.match(/<article [^>]*id="study-card"[^>]*>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(card, 'falta <article id="study-card">');
  assert.match(card, /id="study-front"/);
  assert.match(card, /id="study-back"/);
  assert.match(card, /<button type="button" class="listen-button"[^>]*aria-label="Oír en francés"/);
});

test('el reverso tiene un botón para oír la frase de ejemplo, aparte del de la palabra', () => {
  const back = study.match(/id="study-back"[\s\S]*?<\/article>/)?.[0];
  assert.ok(back, 'falta #study-back');
  const example = back.match(/<div class="study-example"[^>]*>([\s\S]*?)<\/div>\s*<\/div>/)?.[1] ?? '';
  const button = example.match(/<button [^>]*data-listen-example[^>]*>/)?.[0];
  assert.ok(button, 'falta el botón data-listen-example dentro de la frase de ejemplo');
  assert.match(button, /type="button"/);
  assert.match(button, /class="listen-button"/);
  assert.match(button, /aria-label="Oír la frase de ejemplo en francés"/);
  // No debe confundirse con el botón de la palabra (atajo O) ni con las respuestas
  assert.doesNotMatch(button, /data-listen(?!-example)|data-answer|aria-keyshortcuts/);
});

test('Estudiar tiene «Mostrar respuesta» y los cuatro botones de respuesta', () => {
  assert.match(study, /<button type="button"[^>]*id="study-reveal"[^>]*>\s*Mostrar respuesta/);
  const names = { again: 'Otra vez', hard: 'Difícil', good: 'Bien', easy: 'Fácil' };
  for (const [answer, name] of Object.entries(names)) {
    assert.match(study, new RegExp(`<button type="button"[^>]*data-answer="${answer}"[^>]*>[\\s\\S]*?${name}`), `falta ${answer}`);
  }
  assert.match(study, /<button type="button" class="button button-primary study-answer" data-answer="good"/);
});

test('Estudiar tiene el fin de sesión y un aviso anunciable', () => {
  assert.match(study, /id="study-done"/);
  assert.match(study, /Terminaste por hoy/);
  assert.match(study, /id="study-notice"[^>]*role="alert"/);
  assert.match(study, /Añade palabras en Palabras para empezar\./);
});

test('la ventana de ajustes del estudio tiene dirección, algoritmo y nuevas por día', () => {
  const dialog = dialogOf('study-settings');
  assert.ok(dialog !== undefined, 'falta <dialog id="study-settings">');
  assert.match(dialog, /<fieldset[\s\S]*?<legend>Dirección<\/legend>/);
  assert.match(dialog, /<fieldset[\s\S]*?<legend>Algoritmo<\/legend>/);
  // Etapa 18: valores genéricos; el texto de las etiquetas lo pone el JS con el nombre del idioma
  for (const value of ['to-es', 'from-es']) {
    assert.match(dialog, new RegExp(`<input type="radio" name="direction" value="${value}" id="settings-direction-${value}"><label for="settings-direction-${value}"></label>`));
  }
  assert.ok(!dialog.includes('value="fr-es"') && !dialog.includes('value="es-fr"'));
  for (const value of ['sm2', 'leitner']) assert.match(dialog, new RegExp(`type="radio" name="algorithm" value="${value}"`));
  assert.match(dialog, /<input type="number" id="settings-new-per-day"[^>]*min="0" max="100"/);
  assert.ok(hasLabelFor('settings-new-per-day'), 'falta label de settings-new-per-day');
  for (const id of ['settings-algorithm-sm2', 'settings-algorithm-leitner']) {
    assert.ok(hasLabelFor(id), `falta label de ${id}`);
  }
  assert.ok(elementById(html, 'p', 'settings-error-new-per-day') !== undefined, 'falta el error de nuevas por día');
});

// --- Pantalla Quiz (Etapa 4) ---
const quiz = html.match(/<section id="screen-quiz"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
const tagWithId = (source, id) => source.match(new RegExp(`<[a-z][a-z0-9]* [^>]*id="${id}"[^>]*>`))?.[0];

test('Quiz tiene un aviso anunciable y el inicio con los tres modos', () => {
  assert.match(quiz, /id="quiz-notice"[^>]*role="alert"/);
  assert.match(quiz, /id="quiz-start"/);
  const names = { choice: 'Opción múltiple', write: 'Escribir en francés', dictation: 'Dictado' };
  for (const [mode, name] of Object.entries(names)) {
    const button = quiz.match(new RegExp(`<button type="button"[^>]*data-mode="${mode}"[^>]*>[\\s\\S]*?</button>`))?.[0];
    assert.ok(button, `falta el botón ${mode}`);
    assert.ok(button.includes(name), `falta el nombre ${name}`);
    const reasonId = button.match(/aria-describedby="([^"]+)"/)?.[1];
    assert.ok(reasonId, `${mode} sin aria-describedby`);
    assert.ok(tagWithId(quiz, reasonId), `falta el motivo ${reasonId}`);
  }
  assert.match(quiz, /<input type="checkbox" id="quiz-require-accents"/);
  assert.ok(hasLabelFor('quiz-require-accents'), 'falta label de quiz-require-accents');
});

test('Quiz tiene la pregunta con progreso, tarjeta, opciones y campo de respuesta', () => {
  for (const id of ['quiz-question', 'quiz-progress', 'quiz-card', 'quiz-options', 'quiz-answer-form']) {
    assert.ok(tagWithId(quiz, id), `falta #${id}`);
  }
  const card = quiz.match(/<article [^>]*id="quiz-card"[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
  assert.match(card, /<button type="button" class="listen-button"[^>]*aria-label="Oír en francés"/);
  assert.match(card, />Oír<\/button>/);
  assert.match(card, />Oír lento<\/button>/);
  const input = tagWithId(quiz, 'quiz-answer');
  assert.ok(input, 'falta #quiz-answer');
  for (const attr of ['type="text"', 'lang="fr"', 'autocapitalize="none"', 'autocorrect="off"', 'spellcheck="false"',
    'autocomplete="off"', 'enterkeyhint="done"']) {
    assert.ok(input.includes(attr), `#quiz-answer sin ${attr}`);
  }
  assert.ok(hasLabelFor('quiz-answer'), 'falta label de quiz-answer');
  assert.match(quiz, /<button type="submit" class="button button-primary"[^>]*>Comprobar<\/button>/);
  assert.match(quiz, /<button type="button"[^>]*id="quiz-skip"[^>]*>No lo sé<\/button>/);
});

test('Quiz tiene el pinyin de la pregunta y del ejemplo, ocultos y con su lang', () => {
  const card = quiz.match(/<article [^>]*id="quiz-card"[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
  for (const [source, id] of [[card, 'quiz-prompt-reading'], [quiz, 'quiz-example-reading']]) {
    const tag = tagWithId(source, id) ?? '';
    assert.match(tag, /lang="zh-Latn-pinyin"/, id);
    assert.match(tag, / hidden>$/, id);
  }
  const at = (id) => quiz.indexOf(`id="${id}"`);
  assert.ok(at('quiz-example-fr') < at('quiz-example-reading') && at('quiz-example-reading') < at('quiz-example-es'));
});

test('Quiz tiene el ajuste del pinyin en el inicio, oculto hasta saber el idioma', () => {
  const setting = quiz.match(/<fieldset [^>]*id="quiz-pinyin-setting"[^>]*hidden>([\s\S]*?)<\/fieldset>/)?.[1] ?? '';
  assert.match(setting, /<legend>Mostrar pinyin en la pregunta<\/legend>/);
  for (const [value, label] of [['always', 'Siempre'], ['after', 'Después de responder']]) {
    assert.match(setting, new RegExp(`<input type="radio" name="quiz-question-pinyin" value="${value}" id="quiz-pinyin-${value}"><label for="quiz-pinyin-${value}">${label}</label>`));
  }
  const at = quiz.indexOf('id="quiz-pinyin-setting"');
  assert.ok(at > quiz.indexOf('id="quiz-accents-help"') && at < quiz.indexOf('id="quiz-question"'));
});

test('«No lo sé» va antes que «Comprobar» en el HTML, y el orden no se cambia con CSS', () => {
  const actions = quiz.match(/<div class="quiz-answer-actions">([\s\S]*?)<\/div>/)?.[1] ?? '';
  const skip = actions.indexOf('id="quiz-skip"');
  const submit = actions.indexOf('type="submit"');
  assert.ok(skip !== -1 && submit !== -1 && skip < submit);
  // Un solo botón de envío: Intro en el campo sigue comprobando
  const form = quiz.match(/<form id="quiz-answer-form"[\s\S]*?<\/form>/)?.[0] ?? '';
  assert.equal(form.match(/type="submit"/g)?.length, 1);
  const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
  for (const [rule] of css.matchAll(/[^{}]*(quiz-answer-actions|#quiz-skip)[^{}]*\{[^}]*\}/g)) {
    assert.doesNotMatch(rule, /[\s;{]order\s*:|-reverse/, rule);
  }
});

test('el ejemplo del quiz tiene su altavoz, como el de Estudiar', () => {
  const line = quiz.match(/<div class="quiz-example-line">([\s\S]*?)<\/div>/)?.[1] ?? '';
  assert.match(line, /<p id="quiz-example-fr"/);
  assert.match(line, /<button type="button" class="listen-button" id="quiz-example-listen" data-listen-example aria-label="Oír el ejemplo en francés">/);
  const icon = (text) => text.match(/<svg[\s\S]*?<\/svg>/)?.[0];
  assert.equal(icon(line), icon(html.slice(html.indexOf('data-listen-example'))));
});

test('Conversar tiene un enlace para saltar al mensaje, antes del registro', () => {
  const link = chat.indexOf('href="#chat-message"');
  assert.ok(link !== -1, 'falta el enlace a #chat-message');
  assert.match(chat.slice(link - 40, link + 120), /class="skip-link"[^>]*>Ir a tu mensaje<\/a>/);
  assert.ok(link < chat.indexOf('id="chat-log"'), 'el enlace debe ir antes de #chat-log');
});

test('Quiz tiene la respuesta inmediata y el resumen', () => {
  assert.ok(tagWithId(quiz, 'quiz-feedback'), 'falta #quiz-feedback');
  assert.match(tagWithId(quiz, 'quiz-feedback-title') ?? '', /tabindex="-1"/);
  assert.match(quiz, /<button type="button"[^>]*id="quiz-next"[^>]*>Siguiente<\/button>/);
  assert.ok(tagWithId(quiz, 'quiz-summary'), 'falta #quiz-summary');
  assert.match(tagWithId(quiz, 'quiz-summary-title') ?? '', /tabindex="-1"/);
  assert.match(quiz, /<ul [^>]*id="quiz-failed"/);
  assert.match(quiz, /<button type="button"[^>]*id="quiz-again"[^>]*>Otro quiz<\/button>/);
});

// --- Pantalla Progreso (Etapa 5) ---
const progress = sectionOf('progress');

test('Progreso tiene aviso, estado vacío y ya no el texto de relleno', () => {
  assert.match(progress, /<div id="progress-notice" class="notice" role="alert" hidden><\/div>/);
  assert.match(progress, new RegExp('<p id="progress-empty"[^>]*hidden>Aquí verás tu racha y tus respuestas de cada día '
    + 'cuando respondas tu primera tarjeta en Estudiar o en el Quiz\\.</p>'));
  assert.ok(!progress.includes('Aquí verás cuánto has avanzado.'));
});

test('Progreso tiene la racha y el gráfico con su tabla de datos', () => {
  for (const id of ['progress-activity', 'progress-streak', 'progress-streak-number', 'progress-streak-label',
    'progress-today', 'progress-chart', 'progress-table-body']) {
    assert.ok(tagWithId(progress, id), `falta #${id}`);
  }
  assert.match(progress, /<h2[^>]*>Respuestas de los últimos 14 días<\/h2>/);
  const details = progress.match(/<details class="progress-details">\s*<summary>Ver los datos día por día<\/summary>([\s\S]*?)<\/details>/);
  assert.ok(details, 'falta el desplegable de datos');
  assert.match(details[1], /<th scope="col">Día<\/th>/);
  assert.match(details[1], /<th scope="col">Respuestas<\/th>/);
});

test('Progreso tiene el acierto de Estudiar y Quiz', () => {
  assert.match(progress, /<h2[^>]*>Tu constancia<\/h2>/);
  assert.match(progress, /<div class="tile" id="progress-study">/);
  for (const kind of ['study', 'quiz']) {
    assert.ok(tagWithId(progress, `progress-${kind}-percent`), `falta #progress-${kind}-percent`);
    assert.ok(tagWithId(progress, `progress-${kind}-detail`), `falta #progress-${kind}-detail`);
  }
});

// Etapa 18: las secciones por idioma las arma progress-section.js (probado en progress-section.test.js); en el HTML queda el contenedor
test('Progreso tiene «Tus palabras» y un contenedor para una sección por idioma', () => {
  assert.match(progress, /<h2[^>]*>Tus palabras<\/h2>\s*(<!--[\s\S]*?-->\s*)?<div id="progress-languages"><\/div>/);
});

test('Progreso empieza con el objetivo de hoy, con su texto y el trayecto decorativo', () => {
  const progress = sectionOf('progress');
  assert.match(progress, /<section class="goal tile" aria-labelledby="goal-title">\s*<h2 id="goal-title"[^>]*>Objetivo de hoy: dejar el repaso en cero<\/h2>/);
  assert.match(progress, /<p id="goal-text"><\/p>/);
  assert.match(progress, /<div class="trip" aria-hidden="true">/);
  assert.match(progress, /<p id="goal-answers" class="hint"><\/p>/);
});

// --- Datos y copia (Etapa 17, Tanda 4): desplegable al final de Progreso ---
test('«Datos y copia» es un desplegable cerrado al final de Progreso con copia, archivo y ajustes', () => {
  const fold = html.match(/<details id="data-fold" class="fold">([\s\S]*?)<\/details>/)[1];
  assert.match(fold, /<summary>Datos y copia<\/summary>/);
  assert.deepEqual([...fold.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]), ['Copia de seguridad', 'Tus palabras en un archivo', 'Ajustes']);
  for (const [id, text] of [['backup-save', 'Guardar copia'], ['backup-restore', 'Restaurar copia'], ['vocab-import', 'Importar palabras'], ['vocab-export', 'Exportar palabras'], ['data-settings-open', 'Ajustes del estudio']]) {
    assert.match(fold, new RegExp(`id="${id}"[^>]*>${text}</button>`), id);
  }
  assert.match(fold, /<div id="data-notice" class="notice" role="alert" hidden><\/div>/);
  assert.match(fold, /<p id="data-status" class="vocab-message" role="status"><\/p>/);
  assert.match(fold, /<button type="button" class="button button-primary" id="backup-save">Guardar copia<\/button>/);
  assert.match(fold, /<input type="file" id="backup-file" accept="\.json,application\/json" hidden>/);
  assert.match(fold, /<input type="file" id="vocab-file" accept="\.json,\.csv" hidden>/);
  assert.ok(fold.includes('Guarda en un archivo tus palabras, tu progreso y tu historial. '
    + 'Si se borran los datos del navegador, con ese archivo lo recuperas todo.'));
  assert.ok(sectionOf('progress').includes('id="data-fold"'), 'el desplegable está en Progreso');
});
test('«Datos y copia» queda fuera del objetivo y es lo último de Progreso, con las secciones bien cerradas', () => {
  const progress = sectionOf('progress');
  const goal = progress.match(/<section class="goal tile"[^>]*>([\s\S]*?)<\/section>/)[1];
  assert.ok(!goal.includes('data-fold'), 'el desplegable no puede estar dentro de .goal');
  assert.ok(goal.includes('id="goal-answers"'));
  assert.equal(progress.match(/<section\b/g).length, progress.match(/<\/section>/g).length, '<section> sin cerrar');
  assert.match(progress, /<\/details>\s*<\/section>\s*(<!--[\s\S]*?-->\s*)?$/, 'el desplegable es lo último de #screen-progress');
  assert.ok(progress.indexOf('id="progress-languages"') < progress.indexOf('id="data-fold"'));
});
// --- Idioma que estudias (Etapa 18, entrega 2): selector en Ajustes y etiqueta en Aprende ---
test('Ajustes de «Datos y copia» tiene el selector «Idioma que estudias», con las opciones vacías', () => {
  const fold = html.match(/<details id="data-fold" class="fold">([\s\S]*?)<\/details>/)[1];
  const settings = fold.slice(fold.indexOf('<h3 class="fold-title">Ajustes</h3>'));
  const picker = settings.match(/<fieldset class="field lang-picker" id="lang-picker">([\s\S]*?)<\/fieldset>/)?.[1];
  assert.ok(picker, 'falta el fieldset #lang-picker dentro de Ajustes');
  assert.match(picker, /<legend>Idioma que estudias<\/legend>/);
  // Las opciones las pinta js/screens/language-picker.js desde LANGUAGES
  assert.match(picker, /<div class="segmented" id="lang-options"><\/div>/);
  assert.ok(settings.indexOf('id="lang-picker"') < settings.indexOf('id="data-settings-open"'), 'el idioma va antes de «Ajustes del estudio»');
});
test('el selector de idioma tiene el botón «Cambiar idioma», desactivado hasta elegir otro idioma (R8)', () => {
  const picker = html.match(/<fieldset class="field lang-picker" id="lang-picker">([\s\S]*?)<\/fieldset>/)?.[1] ?? '';
  // Los radios solo eligen: el cambio (y la recarga) lo hace este botón, justo después del grupo
  assert.match(picker, /<div class="segmented" id="lang-options"><\/div>\s*<button type="button" class="button button-secondary lang-switch" id="lang-switch" disabled>Cambiar idioma<\/button>/);
});
test('Ajustes tiene una zona de avisos (role="status") para cuando no se puede guardar el idioma', () => {
  const fold = html.match(/<details id="data-fold" class="fold">([\s\S]*?)<\/details>/)[1];
  const settings = fold.slice(fold.indexOf('<h3 class="fold-title">Ajustes</h3>'));
  assert.match(settings, /<div id="lang-notice" class="notice" role="status" hidden><\/div>/);
});
test('junto al título de Aprende hay una etiqueta del idioma, oculta por defecto, que lleva a Progreso', () => {
  const learn = sectionOf('learn');
  assert.match(learn, /<h1 class="plaque" tabindex="-1"><span class="line-dot" aria-hidden="true"><\/span>Aprende<\/h1>\s*<a class="text-link lang-tag" id="learn-lang" href="#\/progreso" hidden><span id="learn-lang-name"><\/span> <span aria-hidden="true">›<\/span><\/a>/);
});
test('Palabras ya no tiene Importar ni Exportar, y conserva Añadir y el mazo', () => {
  const vocab = sectionOf('vocabulary');
  assert.ok(!vocab.includes('id="vocab-import"') && !vocab.includes('id="vocab-export"'));
  assert.match(vocab, /<button type="button"[^>]*id="vocab-add"[^>]*>Añadir palabra<\/button>/);
  const actions = vocab.match(/<div class="vocab-actions">([\s\S]*?)<\/div>/)?.[1] ?? '';
  assert.match(actions, /<button type="button" class="button button-secondary" id="vocab-deck">Añadir 100 palabras A1<\/button>/);
});
test('Aprende ya no tiene la copia de seguridad', () => {
  const learn = sectionOf('learn');
  assert.ok(!learn.includes('backup-save') && !learn.includes('home-notice') && !learn.includes('home-status'));
});

test('la ventana de confirmar la restauración tiene título, texto y los dos botones', () => {
  const dialog = html.match(/<dialog id="restore-confirm" class="dialog" aria-labelledby="restore-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta #restore-confirm');
  assert.match(dialog, /<h2 id="restore-title" class="dialog-title"><\/h2>/);
  assert.match(dialog, /class="restore-text"/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-danger" data-action="confirm">Restaurar<\/button>/);
});

// --- Mejora A de la auditoría: teclado móvil en los campos en francés de Vocabulario ---
test('los campos en francés del formulario no ponen mayúsculas ni corrigen al español', () => {
  const fr = tagWithId(html, 'form-fr');
  const example = tagWithId(html, 'form-example-fr');
  for (const attr of ['lang="fr"', 'autocapitalize="none"', 'autocorrect="off"', 'spellcheck="false"']) {
    assert.ok(fr.includes(attr), `#form-fr sin ${attr}`);
  }
  for (const attr of ['lang="fr"', 'autocapitalize="sentences"', 'autocorrect="off"', 'spellcheck="false"']) {
    assert.ok(example.includes(attr), `#form-example-fr sin ${attr}`);
  }
});

// --- Pantalla Conversar (Etapa 8) ---
const chat = html.match(/<section id="screen-chat"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';

test('Conversar tiene aviso, registro de mensajes anunciable y mensajes restantes', () => {
  assert.match(chat, /<div id="chat-notice" class="notice" role="alert" hidden><\/div>/);
  const log = tagWithId(chat, 'chat-log');
  assert.ok(log, 'falta #chat-log');
  assert.ok(log.includes('aria-live="polite"'), '#chat-log sin aria-live="polite"');
  const remaining = tagWithId(chat, 'chat-remaining');
  assert.ok(remaining, 'falta #chat-remaining');
  assert.ok(remaining.includes('role="status"'), '#chat-remaining sin role="status"');
  assert.ok(remaining.includes('hidden'), '#chat-remaining debe empezar oculto');
});

test('Conversar tiene el campo del mensaje en francés y el botón Enviar', () => {
  const field = tagWithId(chat, 'chat-message');
  assert.ok(field, 'falta #chat-message');
  for (const attr of ['lang="fr"', 'autocapitalize="sentences"', 'autocorrect="off"', 'spellcheck="false"', 'maxlength="500"']) {
    assert.ok(field.includes(attr), `#chat-message sin ${attr}`);
  }
  assert.ok(hasLabelFor('chat-message'), 'falta label de chat-message');
  assert.match(chat, /<button type="submit" class="button button-primary[^"]*" id="chat-send">Enviar<\/button>/);
});

test('Conversar tiene el selector de nivel A1.1 y A1.2', () => {
  assert.match(chat, /<fieldset[\s\S]*?<legend>[^<]*Nivel[^<]*<\/legend>/);
  for (const [value, id] of [['A1.1', 'chat-level-a11'], ['A1.2', 'chat-level-a12']]) {
    assert.match(chat, new RegExp(`type="radio" name="level" value="${value.replace('.', '\\.')}" id="${id}"`));
    assert.ok(new RegExp(`<label for="${id}"[^>]*>${value.replace('.', '\\.')}</label>`).test(chat), `falta label de ${id}`);
  }
});

test('Conversar tiene «Conversación nueva» con su ventana de confirmación', () => {
  assert.match(chat, /<button type="button" class="button button-secondary" id="chat-new"[^>]*>Conversación nueva<\/button>/);
  const dialog = html.match(/<dialog id="chat-confirm-new" class="dialog" aria-labelledby="chat-new-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta #chat-confirm-new');
  assert.match(dialog, /<h2 id="chat-new-title" class="dialog-title">[^<]+<\/h2>/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-danger" data-action="confirm">[^<]+<\/button>/);
});

test('la ventana del código de acceso tiene su campo con etiqueta', () => {
  const dialog = html.match(/<dialog id="chat-code" class="dialog" aria-labelledby="chat-code-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta #chat-code');
  assert.match(dialog, /<h2 id="chat-code-title" class="dialog-title">Código de acceso<\/h2>/);
  const input = tagWithId(dialog, 'chat-code-input');
  assert.ok(input, 'falta #chat-code-input');
  for (const attr of ['type="password"', 'autocomplete="off"']) assert.ok(input.includes(attr), `#chat-code-input sin ${attr}`);
  assert.ok(hasLabelFor('chat-code-input'), 'falta label de chat-code-input');
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="submit" class="button button-primary">[^<]+<\/button>/);
});

// --- Conversar: voz (Etapa 9) ---
test('Conversar tiene el interruptor «Escuchar primero» en las herramientas', () => {
  const tools = chat.match(/<div class="chat-tools">([\s\S]*?)<\/div>\s*<p id="chat-empty"/)?.[1] ?? '';
  const toggle = tagWithId(tools, 'chat-listen-first');
  assert.ok(toggle, 'falta #chat-listen-first en .chat-tools');
  assert.ok(toggle.startsWith('<input') && toggle.includes('type="checkbox"'), '#chat-listen-first debe ser una casilla');
  assert.match(tools, /<label for="chat-listen-first"[^>]*>Escuchar primero<\/label>/);
});

test('Conversar tiene el botón «Hablar», oculto hasta saber si hay reconocimiento', () => {
  const mic = chat.match(/<button [^>]*id="chat-mic"[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(mic, 'falta #chat-mic');
  const openTag = mic[0].slice(0, mic[0].indexOf('>')); // solo la etiqueta de apertura
  for (const attr of ['type="button"', 'aria-pressed="false"', 'hidden']) assert.ok(openTag.includes(attr), `#chat-mic sin ${attr}`);
  assert.match(mic[1], />Hablar</);
});

test('Conversar tiene la línea del texto parcial, oculta y sin aria-live', () => {
  const interim = tagWithId(chat, 'chat-interim');
  assert.ok(interim, 'falta #chat-interim');
  assert.ok(interim.includes('hidden'), '#chat-interim sin hidden');
  assert.ok(!interim.includes('aria-live'), '#chat-interim no debe tener aria-live');
});

test('la ventana del aviso de privacidad tiene título, texto y los dos botones', () => {
  const dialog = html.match(/<dialog id="chat-voice-privacy" class="dialog" aria-labelledby="chat-voice-privacy-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta #chat-voice-privacy');
  assert.match(dialog, /<h2 id="chat-voice-privacy-title" class="dialog-title">Tu voz sale del dispositivo<\/h2>/);
  assert.ok(dialog.includes('<p>Para convertir tu voz en texto, el navegador envía el audio a su servicio de reconocimiento. En Chrome para Android es probablemente Google. Solo se envía mientras el micrófono está activo, y la app no guarda el audio.</p>'),
    'falta el texto exacto del aviso');
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-primary" data-action="confirm">Usar el micrófono<\/button>/);
});

// --- Conversar: consultar palabras (Etapa 10) ---
test('la tarjeta de palabras es una ventana con título enlazado', () => {
  const dialog = html.match(/<dialog id="word-card" class="dialog word-card[^"]*" aria-labelledby="word-card-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta <dialog id="word-card"> con aria-labelledby="word-card-title"');
  assert.match(dialog, /<h2 id="word-card-title"[^>]*lang="fr"[^>]*><\/h2>/);
});

test('la tarjeta de palabras tiene «Buscando…» anunciable y un aviso de errores', () => {
  const dialog = dialogOf('word-card') ?? '';
  assert.match(dialog, /<p class="word-card-status" role="status">Buscando…<\/p>/);
  assert.match(dialog, /<div class="notice word-card-notice" role="alert" hidden><\/div>/);
});

test('la tarjeta de palabras tiene los botones Escuchar, Guardar y Cerrar', () => {
  const dialog = dialogOf('word-card') ?? '';
  assert.match(dialog, /<button type="button" class="button button-secondary chat-listen" data-action="listen"[^>]*><span aria-hidden="true">🔊<\/span><span>Escuchar<\/span><\/button>/);
  assert.match(dialog, /<button type="button" class="button button-primary word-card-save" data-action="save"[^>]*>Guardar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cerrar<\/button>/);
});

// --- Pantalla Leer (Etapa 11) ---
const reader = html.match(/<section id="screen-reader"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';
const buttonWithText = (source, text) => new RegExp(`<button [^>]*>${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</button>`).test(source);

test('Leer es su propia sección con la línea marrón y el título enfocable', () => {
  assert.match(html, /<section id="screen-reader" class="screen line-reader" hidden>/);
  assert.match(reader, /<h1 class="plaque" tabindex="-1"><span class="line-dot" aria-hidden="true"><\/span>Leer<\/h1>/);
});

test('Leer tiene aviso, zona de estado anunciable y la biblioteca vacía', () => {
  assert.match(reader, /<div id="reader-notice" class="notice" role="alert" hidden><\/div>/);
  const status = tagWithId(reader, 'reader-status');
  assert.ok(status, 'falta #reader-status');
  assert.ok(status.includes('role="status"'), '#reader-status sin role="status"');
  assert.match(reader, /<p id="reader-empty" class="empty">Aquí verás tus lecturas\. Pide a Claude una historia a tu nivel\.<\/p>/);
  assert.ok(tagWithId(reader, 'reader-list'), 'falta la lista #reader-list');
});

test('Leer tiene los botones con su texto exacto', () => {
  for (const text of ['Nueva historia', 'Escuchar', 'Más lento', 'Marcar como leída', 'Aprobar', 'Descartar',
    'Borrar historia', '¿Lo entendiste? Responder 4 preguntas', 'Comprobar', 'Siguiente', 'Volver a intentar']) {
    assert.ok(buttonWithText(reader, text), `falta el botón «${text}»`);
  }
});

test('el lector tiene el título de la historia enfocable, el aviso de REVISAR y el texto en francés', () => {
  assert.match(reader, /<h2 id="reader-title" [^>]*lang="fr"[^>]*tabindex="-1"[^>]*><\/h2>/);
  assert.match(reader, /<span [^>]*class="tag-review"[^>]*>REVISAR<\/span>/);
  assert.match(reader, />Esta historia aún no está revisada\.</);
  assert.match(reader, /<div id="reader-text" class="reader-text" lang="fr"><\/div>/);
});

test('el cuestionario pregunta con botones de opción dentro de un fieldset con leyenda', () => {
  assert.match(reader, /<fieldset [^>]*id="reader-quiz-fieldset"[^>]*>\s*<legend id="reader-quiz-question"[^>]*><\/legend>/);
  assert.ok(tagWithId(reader, 'reader-quiz-options'), 'falta #reader-quiz-options');
});

test('la ventana «Nueva historia» tiene nivel, tema y «Preguntas en:» con Español marcado', () => {
  const dialog = html.match(/<dialog id="reader-new-dialog" class="dialog" aria-labelledby="reader-new-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta <dialog id="reader-new-dialog">');
  assert.match(dialog, /<h2 id="reader-new-title" class="dialog-title">Nueva historia<\/h2>/);
  assert.match(dialog, /<fieldset[^>]*>\s*<legend>Nivel<\/legend>/);
  for (const [value, id] of [['A1.1', 'reader-level-a11'], ['A1.2', 'reader-level-a12'], ['A2', 'reader-level-a2']]) {
    assert.match(dialog, new RegExp(`<input type="radio" name="story-level" value="${value.replace('.', '\\.')}" id="${id}"`));
    assert.ok(hasLabelFor(id), `falta label de ${id}`);
  }
  assert.match(dialog, /value="A1\.2" id="reader-level-a12" checked>/);
  const topic = tagWithId(dialog, 'reader-topic');
  assert.ok(topic, 'falta #reader-topic');
  assert.ok(topic.includes('maxlength="60"'), '#reader-topic sin maxlength="60"');
  assert.match(html, /<label for="reader-topic">Tema \(opcional\)<\/label>/);
  assert.match(dialog, /<fieldset[^>]*>\s*<legend>Preguntas en:<\/legend>/);
  assert.match(dialog, /<input type="radio" name="quiz-lang" value="es" id="reader-quiz-es" checked><label for="reader-quiz-es">Español<\/label>/);
  assert.match(dialog, /<input type="radio" name="quiz-lang" value="fr" id="reader-quiz-fr"><label for="reader-quiz-fr">Francés<\/label>/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="submit" class="button button-primary">Escribir historia<\/button>/);
});

test('la ventana de borrar una historia pide confirmación', () => {
  const dialog = html.match(/<dialog id="reader-confirm-delete" class="dialog" aria-labelledby="reader-delete-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta <dialog id="reader-confirm-delete">');
  assert.match(dialog, /<h2 id="reader-delete-title" class="dialog-title">¿Borrar esta historia\?<\/h2>/);
  assert.match(dialog, /<p>No se puede deshacer\.<\/p>/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-danger" data-action="confirm">Borrar<\/button>/);
});

// --- Pantalla Construir frases (Etapa 12) ---
const build = html.match(/<section id="screen-build"[^>]*>([\s\S]*?)<\/section>/)?.[1] ?? '';

test('Construir es su propia sección con su línea y el título enfocable', () => {
  assert.match(html, /<section id="screen-build" class="screen line-build" hidden>/);
  assert.match(build, /<h1 class="plaque" tabindex="-1"><span class="line-dot" aria-hidden="true"><\/span>Construir frases<\/h1>/);
});

test('Construir tiene aviso, zona de estado y la región que anuncia las fichas', () => {
  assert.match(build, /<div id="build-notice" class="notice" role="alert" hidden><\/div>/);
  const status = tagWithId(build, 'build-status');
  assert.ok(status, 'falta #build-status');
  assert.ok(status.includes('role="status"'), '#build-status sin role="status"');
  const live = tagWithId(build, 'build-order-live');
  assert.ok(live, 'falta #build-order-live');
  assert.ok(live.includes('aria-live="polite"'), '#build-order-live sin aria-live="polite"');
});

// --- Construir sin lista propia (Etapa 17): la ruta vive en Aprende ---
test('la lección y el repaso vuelven a Aprende, y Construir ya no tiene lista propia', () => {
  const build = sectionOf('build');
  assert.equal([...build.matchAll(/<a class="text-link" href="#\/aprende"><span aria-hidden="true">‹<\/span> Aprende<\/a>/g)].length, 2);
  assert.ok(!build.includes('href="#/construir"'));
  assert.ok(!build.includes('id="build-index"'));
});

test('Construir ya no tiene «Continuar», «Repasar (N)», el aviso de fin ni la ruta vieja', () => {
  for (const id of ['build-continue', 'build-review-start', 'build-all-done', 'build-route', 'build-route-a1', 'build-route-a2', 'build-list']) {
    assert.ok(!build.includes(`id="${id}"`), `sobra #${id}`);
  }
  assert.ok(!build.includes('Todas las lecciones'), 'sobra «Todas las lecciones»');
});

test('la lección tiene su título enfocable y las secciones en orden', () => {
  assert.match(build, /<h2 id="build-title" [^>]*tabindex="-1"[^>]*><\/h2>/);
  const titles = [...build.matchAll(/<h3 [^>]*>([^<]+)<\/h3>/g)].map((m) => m[1]);
  assert.deepEqual(titles, ['La idea', 'El bloque', 'Cómo pensarlo', 'Ejemplos', 'Trampa común', 'Practicar', 'Fuentes']);
});

test('la práctica tiene sus botones, el contador, el enunciado enfocable y el fin', () => {
  for (const text of ['Practicar', 'Comprobar', 'Siguiente', 'Borrar todo']) {
    assert.ok(buttonWithText(build, text), `falta el botón «${text}»`);
  }
  assert.ok(tagWithId(build, 'build-count'), 'falta #build-count');
  assert.match(build, /<p id="build-prompt" [^>]*tabindex="-1"[^>]*><\/p>/);
  assert.match(build, /<p id="build-verdict" [^>]*tabindex="-1"[^>]*><\/p>/);
  assert.match(build, /<p id="build-done" [^>]*tabindex="-1"[^>]*>Terminaste la práctica de esta lección\.<\/p>/);
});

test('el ejercicio order tiene las zonas «Tu frase» y «Fichas» con su nombre', () => {
  for (const [list, label, text] of [['build-placed', 'build-placed-label', 'Tu frase'], ['build-tiles', 'build-tiles-label', 'Fichas']]) {
    assert.match(build, new RegExp(`id="${label}"[^>]*>${text}<`));
    const tag = tagWithId(build, list);
    assert.ok(tag, `falta #${list}`);
    assert.ok(tag.includes(`aria-labelledby="${label}"`), `#${list} sin aria-labelledby`);
  }
});

test('el campo de gap y fix escribe en francés sin corregir ni completar, con su etiqueta', () => {
  const input = tagWithId(build, 'build-answer');
  assert.ok(input, 'falta #build-answer');
  for (const attr of ['type="text"', 'lang="fr"', 'autocomplete="off"', 'autocorrect="off"', 'autocapitalize="off"', 'spellcheck="false"']) {
    assert.ok(input.includes(attr), `#build-answer sin ${attr}`);
  }
  assert.ok(hasLabelFor('build-answer'), 'falta label de build-answer');
});

test('la fila de acentos tiene un botón por letra con su nombre «Insertar …»', () => {
  for (const letter of ['à', 'â', 'ç', 'é', 'è', 'ê', 'ë', 'î', 'ï', 'ô', 'ù', 'û', 'œ']) {
    assert.match(build, new RegExp(`<button type="button" [^>]*data-letter="${letter}" aria-label="Insertar ${letter}"[^>]*>${letter}</button>`));
  }
});

// --- Frase libre, repaso e Inicio (Etapa 12, Tarea 11) ---
test('la situación tiene un campo de varias líneas en francés, sin autocorrección y con su etiqueta', () => {
  const field = tagWithId(build, 'build-free-answer');
  assert.ok(field, 'falta #build-free-answer');
  assert.ok(field.startsWith('<textarea '), '#build-free-answer no es un <textarea>');
  for (const attr of ['lang="fr"', 'autocomplete="off"', 'autocorrect="off"', 'autocapitalize="off"', 'spellcheck="false"', 'aria-describedby="build-free-help"']) {
    assert.ok(field.includes(attr), `#build-free-answer sin ${attr}`);
  }
  assert.ok(hasLabelFor('build-free-answer'), 'falta label de build-free-answer');
  assert.match(build, /<p id="build-free-help" [^>]*>Si tu frase no coincide con un modelo, se envía a Claude \(Anthropic\) para corregirla\.<\/p>/);
});

test('la situación tiene su enunciado, Comprobar, el resultado enfocable y los recuadros', () => {
  assert.ok(tagWithId(build, 'build-free-count'), 'falta #build-free-count');
  assert.ok(tagWithId(build, 'build-free-situation'), 'falta #build-free-situation');
  assert.match(build, /<button type="button" [^>]*id="build-free-check"[^>]*>Comprobar<\/button>/);
  assert.match(build, /<button type="button" [^>]*id="build-free-next"[^>]*hidden>Siguiente<\/button>/);
  assert.match(build, /<p id="build-free-verdict" [^>]*tabindex="-1"[^>]*><\/p>/);
  assert.match(build, /id="build-free-errors"/);
  assert.match(build, /<p class="build-suggestion-title">Sugerencia<\/p>/);
  assert.match(build, /<p class="build-models-title">Respuestas modelo<\/p>/);
  assert.match(build, /<ul id="build-free-models" [^>]*lang="fr"[^>]*><\/ul>/);
  assert.match(build, /<div id="build-free-error" class="notice" role="alert" hidden><\/div>/);
  const status = tagWithId(build, 'build-free-status');
  assert.ok(status?.includes('role="status"'), '#build-free-status sin role="status"');
});

test('el repaso tiene el vacío, el fin y el botón «Quitar del repaso»', () => {
  assert.match(build, /<p id="build-review-empty" [^>]*tabindex="-1"[^>]*>No tienes nada que repasar hoy\. Los ejercicios que falles 2 veces aparecerán aquí\.<\/p>/);
  assert.match(build, /<p id="build-review-done" [^>]*tabindex="-1"[^>]*>Terminaste el repaso\.<\/p>/);
  assert.match(build, /<button type="button" [^>]*id="build-remove"[^>]*hidden>Quitar del repaso<\/button>/);
});

test('la ventana de quitar una frase del repaso pide confirmación', () => {
  const dialog = html.match(/<dialog id="build-confirm-remove" class="dialog" aria-labelledby="build-remove-title">([\s\S]*?)<\/dialog>/)?.[1];
  assert.ok(dialog, 'falta <dialog id="build-confirm-remove">');
  assert.match(dialog, /<h2 id="build-remove-title" class="dialog-title">¿Quitar esta frase de tu repaso\?<\/h2>/);
  assert.match(dialog, /<p>No se puede deshacer\.<\/p>/);
  assert.match(dialog, /<button type="button" class="button button-secondary" data-action="close">Cancelar<\/button>/);
  assert.match(dialog, /<button type="button" class="button button-danger" data-action="confirm">Quitar<\/button>/);
});

// --- Aprende (Etapa 17): repaso de hoy y carrusel de lecciones ---
test('Aprende tiene el repaso de hoy con la línea del día y su acción', () => {
  const learn = sectionOf('learn');
  assert.match(learn, /<section class="today tile" aria-labelledby="today-title"[^>]*>/);
  assert.match(learn, /<h2 id="today-title"[^>]*>[\s\S]*Repaso de hoy<\/h2>/);
  assert.match(learn, /<ol class="dayline" aria-label="Orden del día">/);
  assert.match(learn, /<a class="button button-primary today-action" id="today-action"/);
  assert.match(learn, /<a class="text-link" href="#\/practica">Practicar algo más<\/a>/);
});

// El aviso de lecciones que no cargaron, encima del bloque «Lecciones» (Construir ya no tiene lista)
test('Aprende tiene su aviso de lecciones, anunciable y oculto, antes de «Lecciones»', () => {
  const learn = sectionOf('learn');
  assert.match(learn, /<div id="learn-notice" class="notice" role="alert" hidden><\/div>/);
  const at = learn.indexOf('id="learn-notice"');
  assert.ok(at > learn.indexOf('id="today-title"') && at < learn.indexOf('class="learn-title"'), 'el aviso va entre el repaso de hoy y «Lecciones»');
});

test('las lecciones son un carrusel por nivel, enfocable y con nombre', () => {
  for (const level of ['a1', 'a2']) {
    assert.match(html, new RegExp(`<h3 id="learn-level-${level}"[^>]*>${level.toUpperCase()}</h3>`));
    assert.match(html, new RegExp(`<ol id="learn-route-${level}" class="carousel" tabindex="0" aria-labelledby="learn-level-${level}" hidden>`));
  }
});

// Antes del primer refresh() no se ven títulos, carruseles vacíos ni un botón sin texto
test('Aprende llega con las lecciones y la acción ocultas hasta que se rellenan', () => {
  const learn = sectionOf('learn');
  assert.match(learn, /<section class="today tile" aria-labelledby="today-title" hidden>/, 'el repaso de hoy llega oculto');
  assert.match(learn, /<h2 class="learn-title" hidden>Lecciones<\/h2>/);
  for (const id of ['learn-level-a1', 'learn-route-a1', 'learn-hint-a1', 'learn-level-a2', 'learn-route-a2', 'learn-hint-a2', 'today-action', 'today-more']) {
    const tag = tagWithId(learn, id);
    assert.ok(tag, `falta #${id}`);
    assert.match(tag, /\shidden[\s>]/, `#${id} no llega oculto`);
  }
});

// La tarjeta «Construir frases» de Inicio desaparece: la cubren el repaso de hoy y el carrusel
test('Aprende ya no tiene la tarjeta «Construir frases» ni la frase de bienvenida; el repaso va antes de las lecciones', () => {
  const learn = sectionOf('learn');
  assert.ok(!learn.includes('home-build'), 'sobra la tarjeta .home-build');
  assert.ok(!learn.includes('Bonjour'), 'sobra la frase «Bonjour…»');
  assert.ok(learn.indexOf('id="today-title"') < learn.indexOf('id="learn-route-a1"'), 'el repaso va antes de las lecciones');
  assert.ok(!learn.includes('Copia de seguridad'), 'la copia ya no está en Aprende');
});

test('cada lección tiene un enlace visible para volver a Aprende', () => {
  const lesson = html.match(/<article id="build-lesson"[^>]*>([\s\S]*?)<\/article>/);
  assert.ok(lesson, 'falta el artículo de la lección');
  const link = lesson[1].match(/<p class="build-back">(<a [^>]*href="#\/aprende"[^>]*>[\s\S]*?<\/a>)<\/p>/);
  assert.ok(link, 'la lección no tiene «‹ Aprende» en su .build-back');
  assert.equal(link[1], '<a class="text-link" href="#/aprende"><span aria-hidden="true">‹</span> Aprende</a>');
});

// En el móvil la barra no tiene Construir: desde el repaso también hay que poder volver
test('el repaso tiene un enlace visible para volver a Aprende', () => {
  const review = html.match(/<div id="build-review"[^>]*>([\s\S]*?)<!-- Lección/);
  assert.ok(review, 'falta el bloque del repaso');
  const link = review[1].match(/<p class="build-back">(<a [^>]*href="#\/aprende"[^>]*>[\s\S]*?<\/a>)<\/p>/);
  assert.ok(link, 'el repaso no tiene «‹ Aprende» en su .build-back');
  assert.equal(link[1], '<a class="text-link" href="#/aprende"><span aria-hidden="true">‹</span> Aprende</a>');
  // Fuera de los mensajes de vacío y de fin: se ve siempre
  assert.ok(review[1].indexOf(link[0]) < review[1].indexOf('build-review-empty'), 'el enlace va antes de los mensajes');
});

// --- Traducción en Leer (Etapa 15) ---
test('el lector tiene la barra de traducción con la casilla «Mostrar traducción siempre» y su etiqueta', () => {
  const bar = reader.match(/<div id="reader-translation-bar"[^>]*>([\s\S]*?)<!-- fin de la barra de traducción -->/)?.[1];
  assert.ok(bar, 'falta #reader-translation-bar');
  assert.match(bar, /<input type="checkbox" id="reader-show-translation">/);
  assert.match(bar, /<label for="reader-show-translation">Mostrar traducción siempre<\/label>/);
});

test('la barra de traducción tiene REVISAR con «Aprobar traducción» y «Descartar traducción»', () => {
  const box = reader.match(/<div id="reader-translation-review"[^>]*hidden>([\s\S]*?)<\/div>\s*<\/div>/)?.[1];
  assert.ok(box, 'falta #reader-translation-review oculto');
  assert.match(box, /<span [^>]*class="tag-review"[^>]*>REVISAR<\/span>/);
  assert.match(box, /<button type="button" [^>]*id="reader-approve-translation"[^>]*>Aprobar traducción<\/button>/);
  assert.match(box, /<button type="button" [^>]*id="reader-discard-translation"[^>]*>Descartar traducción<\/button>/);
});

test('la barra de traducción tiene «Generar traducción» y la nota de «no se puede traducir», ocultos', () => {
  assert.match(reader, /<button type="button" [^>]*id="reader-translate"[^>]*hidden>Generar traducción<\/button>/);
  const note = tagWithId(reader, 'reader-translate-note');
  assert.ok(note, 'falta #reader-translate-note');
  assert.ok(note.includes('hidden'), '#reader-translate-note debe empezar oculto');
});

test('la barra de traducción va antes del texto de la historia', () => {
  assert.ok(reader.indexOf('id="reader-translation-bar"') < reader.indexOf('id="reader-text"'));
  assert.ok(reader.indexOf('id="reader-translation-bar"') > 0);
});

test('la historia abierta tiene como primer elemento el enlace «‹ Leer» a la biblioteca', () => {
  const story = html.match(/<article id="reader-story"[^>]*>\s*([\s\S]*)/)?.[1] ?? '';
  assert.ok(story.startsWith('<p class="back-link"><a class="text-link" href="#/leer"><span aria-hidden="true">‹</span> Leer</a></p>'));
});

test('Palabras vacía ofrece el mazo A1 como acción principal y añadir una palabra', () => {
  const block = html.match(/<div id="vocab-start"[^>]*hidden[^>]*>([\s\S]*?)<\/div>/)[1];
  assert.match(block, /Todavía no tienes palabras\./);
  assert.match(block, /Empieza con 100 palabras frecuentes de nivel A1 o añade las tuyas\./);
  assert.match(block, /<button type="button" class="button button-primary" id="vocab-start-deck">Añadir 100 palabras A1<\/button>/);
  assert.match(block, /<button type="button" class="button button-secondary" id="vocab-start-add">Añadir palabra<\/button>/);
});

test('Estudiar y Quiz sin palabras llevan a Palabras', () => {
  for (const id of ['study-empty-go', 'quiz-empty-go']) assert.match(html, new RegExp(`<a class="button button-secondary" id="${id}" href="#/vocabulario">Ir a Palabras</a>`));
  assert.match(html, /<p id="quiz-empty"[^>]*hidden[^>]*>Añade palabras en Palabras para empezar\.<\/p>/);
});

test('todos los id de index.html son únicos', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const repeated = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  assert.deepEqual(repeated, []);
});

test('screen-french-only tiene título enfocable, la nota y el enlace de vuelta', () => {
  const section = sectionOf('french-only');
  assert.match(section, /<section id="screen-french-only" class="screen" hidden>/);
  assert.match(section, /<h1 class="plaque" tabindex="-1">[\s\S]*<span id="french-only-title"><\/span><\/h1>/);
  assert.match(section, /<p class="notice" id="french-only-note">Por ahora, solo en francés\.<\/p>/);
  assert.match(section, /<p class="back-link"><a class="text-link" id="french-only-back" href="#\/aprende"><span aria-hidden="true">‹<\/span> <span id="french-only-back-label">Aprende<\/span><\/a><\/p>/);
});

test('Aprende tiene la nota de lo que es solo de francés, oculta', () => {
  assert.match(html, /<p class="notice" id="learn-french-note" hidden>Las lecciones y las frases, por ahora, solo en francés\.<\/p>/);
});
