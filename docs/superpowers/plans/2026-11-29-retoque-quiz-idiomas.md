# Retoque del quiz en idiomas — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (o subagent-driven-development). Pasos con casillas.

**Goal:** pinyin en la pregunta (con ajuste) y en el ejemplo, nuevo orden de botones y audio del ejemplo en el quiz.

**Architecture:** una preferencia nueva en su propio módulo (`quiz-prefs.js`); dos funciones puras en `js/screens/quiz.js` deciden qué pinyin se ve; el resto es HTML, CSS y cableado.

**Tech Stack:** JavaScript sin dependencias, `node --test`, ESLint.

**Spec:** `docs/superpowers/specs/2026-11-29-retoque-quiz-idiomas-design.md`

## Global Constraints
- Sin dependencias nuevas. Nombres en inglés, comentarios breves en español, texto siempre con `textContent`.
- `lang="zh-Latn-pinyin"` en todo pinyin. Textos exactos: «Mostrar pinyin en la pregunta», «Siempre», «Después de responder», «Oír el ejemplo en <idioma en minúsculas>».
- Botones táctiles de 44 px o más; foco visible.
- No se debilita ninguna prueba. TDD: ver fallar cada prueba antes del código.
- Cada commit deja `npm test` y `npm run lint` en verde y acaba con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus
1. Francés (sin lectura) o chino sin palabras: el ajuste no se ve, aunque `renderStart` vuelve a mostrar los hijos de `#quiz-start` (Tarea 2).
2. Pinyin de la pregunta anterior que quede visible en un dictado o en «escribir» y regale la respuesta (Tareas 2 y 5).
3. El bucle que pone `lang` a los `[lang]` de `#quiz-question` pisa `zh-Latn-pinyin` (Tarea 2).
4. Palabra sin pinyin o sin ejemplo: no queda una línea vacía ni un pinyin de ejemplo suelto (Tarea 2).
5. Almacenamiento bloqueado o dañado: «Siempre», sin romper (Tarea 1).

---

### Task 1: Preferencia del pinyin

**Files:** Create `js/lib/quiz-prefs.js`, `tests/quiz-prefs.test.js`. Modify `sw.js`, `tests/precache.test.js`.

**Interfaces — Produces:** `QUIZ_PREFS_KEY = 'app-frances-quiz'`; `createQuizPrefs(backend)` → `{ load(): { questionPinyin: 'always'|'after' }, save(change): void }`. Ninguno lanza.

- [ ] Prueba (con `memory()` como en `tests/reader-prefs.test.js`):
  - clave `'app-frances-quiz'`;
  - sin nada → `{ questionPinyin: 'always' }`;
  - `save({ questionPinyin: 'after' })` y otra instancia con el mismo backend → `'after'`;
  - `'{no'`, `'null'`, `{"questionPinyin":"nunca"}` y un backend que lanza en `getItem`/`setItem` → `'always'` y `save` no lanza.
- [ ] En `tests/precache.test.js`: la prueba de versión espera `'v40'` y que `PRECACHE_URLS` incluya `js/lib/quiz-prefs.js`.
- [ ] `npm test` → fallan las nuevas.
- [ ] Crear el módulo (mismo patrón que `reader-prefs.js`); en `sw.js`, `CACHE_VERSION = 'v40'` y añadir el archivo.
- [ ] `npm test && npm run lint` → verde. Commit `feat: preferencia del pinyin en el quiz y caché v40`.

### Task 2: Pinyin en la pregunta, ajuste y pinyin del ejemplo

**Files:** Modify `js/screens/quiz.js`, `js/main.js:185`, `index.html` (sección Quiz), `css/styles.css`, `tests/screen-texts.test.js`, `tests/index-html.test.js`.

**Interfaces — Consumes:** `createQuizPrefs`; `fillReading(node, text)` de `./vocabulary.js`.
**Produces:** exportadas desde `quiz.js`:
- `questionReading(language, word, { mode, direction, answered, setting }) → string|null`: solo si `language.reading`, `mode === 'choice'`, `direction !== 'from-es'` y (`setting === 'always'` o `answered`).
- `exampleReading(language, word) → string|null`: solo si `language.reading?.example` y `word.exampleTerm`.
- `initQuiz` recibe además `backend`.

- [ ] Pruebas en `screen-texts.test.js`, con `word = { term: '你好', exampleTerm: '你好！', fields: { pinyin: 'nǐ hǎo', examplePinyin: 'Nǐ hǎo!' } }`:
  - `choice`/`to-es`: `always` sin responder → `'nǐ hǎo'`; `after` sin responder → `null`; `after` respondida → `'nǐ hǎo'`;
  - `write`, `dictation` y `choice`/`from-es` → `null` con los dos valores, respondida o no;
  - francés → `null`; chino sin `fields` → `null`;
  - `exampleReading`: chino → `'Nǐ hǎo!'`; sin `exampleTerm`, sin `examplePinyin` o en francés → `null`;
  - cableado (sobre el código fuente): el bucle de `lang` usa `:not([lang="zh-Latn-pinyin"])`; `$('#quiz-pinyin-setting').hidden = noWords || !language.reading` va después del bucle de `start.children`; `main.js` pasa `backend` a `initQuiz`.
- [ ] Pruebas en `index-html.test.js`:
  - `#quiz-prompt-reading` está dentro de `#quiz-card`, con `lang="zh-Latn-pinyin"` y `hidden`;
  - `#quiz-example-reading`, igual, entre `#quiz-example-fr` y `#quiz-example-es`;
  - `<fieldset id="quiz-pinyin-setting" … hidden>` en `#quiz-start`, después de `#quiz-accents-help`, con `<legend>Mostrar pinyin en la pregunta</legend>` y dos radios `name="quiz-question-pinyin"` (`always`, `after`) con sus `label`.
- [ ] `npm test` → fallan.
- [ ] HTML: los tres elementos; el ajuste usa `fieldset.field` + `.segmented`, como «Dirección».
- [ ] CSS: `.quiz-prompt-reading` como `.study-reading`; `#quiz-example-reading` en `--text-muted`.
- [ ] `quiz.js`: leer la preferencia una vez al arrancar en una variable; marcar el radio; en `change`, cambiar la variable y `save` (así vale aunque no se pueda guardar). Una función local pinta `#quiz-prompt-reading` con `fillReading(questionReading(...))`; se llama en `showQuestion` (antes de `card.focus()`) y en `showFeedback`. En `showFeedback`, `fillReading($('#quiz-example-reading'), exampleReading(language, word))`.
- [ ] `npm test && npm run lint` → verde. Commit `feat: pinyin en la pregunta y en el ejemplo del quiz`.

### Task 3: Orden de los botones

**Files:** Modify `index.html` (`.quiz-answer-actions`), `tests/index-html.test.js`.

- [ ] Pruebas: en `.quiz-answer-actions`, `id="quiz-skip"` aparece antes que `type="submit"`; es el único `type="submit"` de `#quiz-answer-form`; ninguna regla `.quiz-answer-actions` ni de sus botones en `styles.css` usa `order:` ni `row-reverse`.
- [ ] `npm test` → falla la del orden.
- [ ] Intercambiar las dos líneas del HTML. Sin cambios de CSS.
- [ ] `npm test && npm run lint` → verde. Commit `feat: «No lo sé» a la izquierda y «Comprobar» a la derecha`.

### Task 4: Audio del ejemplo

**Files:** Modify `index.html`, `js/screens/quiz.js`, `css/styles.css`, `tests/screen-texts.test.js`, `tests/index-html.test.js`.

**Interfaces — Produces:** `quizTexts(language).listenExample`.

- [ ] Pruebas:
  - `listenExample` es «Oír el ejemplo en francés / italiano / alemán / chino» (actualizar los `deepEqual` completos de `quizTexts`);
  - HTML: `.quiz-example-line` contiene `#quiz-example-fr` y un `button type="button" class="listen-button" id="quiz-example-listen" data-listen-example aria-label="Oír el ejemplo en francés"` con el mismo SVG;
  - cableado: se le pone `texts.listenExample`; `.hidden = voiceReady === false`; el clic llama `speakWord($('#quiz-example-fr').textContent)` y no llama a `record` ni a `showQuestion`.
- [ ] `npm test` → fallan.
- [ ] Implementar. CSS: `.quiz-example-line` en fila (`space-between`), el texto con `min-width: 0`.
- [ ] `npm test && npm run lint` → verde. Commit `feat: audio del ejemplo en el quiz`.

(El corte del audio anterior ya lo prueba `tests/study-example-audio.test.js`: `cancel` y después `speak`.)

### Task 5: Documentación y verificación en la app

**Files:** Modify `README.md` (Quiz, chino y lista de comprobación), `DESIGN.md` (Pantalla Quiz).

- [ ] README y DESIGN: ajuste, pinyin, orden de botones y altavoz del ejemplo.
- [ ] `npm start` y Chromium sin ventana (guion temporal en la carpeta temporal, controlado con el WebSocket de Node; no se sube), a 360 px y 1280 px, entrando tocando desde Inicio. Comprobar:
  - chino: «siempre» y «después»; sin pinyin en dictado, escribir y español → caracteres, también justo después de una pregunta con pinyin; el ajuste se recuerda al recargar;
  - francés: sin ajuste ni pinyin;
  - orden visual, Tab (campo → «No lo sé» → «Comprobar») e Intro reales;
  - altavoz del ejemplo en los 4 idiomas con una voz simulada (texto leído = texto visible, `cancel` antes de `speak`) y oculto sin voz;
  - sin errores de consola, sin desplazamiento horizontal y funcionamiento sin conexión tras la primera carga.
- [ ] `npm test && npm run lint`; releer `git diff main`. Commit `docs: README y DESIGN del retoque del quiz`.
- [ ] Informe de 6 puntos, propuestas (a), (b), (c) y lo no verificado (Android real, voces reales, TalkBack).
