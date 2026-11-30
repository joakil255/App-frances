# Etapa 18, entrega 4b: el Quiz en chino — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** el Quiz en chino tiene los tres modos. Escribir y Dictado piden el pinyin con tonos y avisan «solo te falló el tono». La opción múltiple mezcla las dos direcciones. Además se arreglan la búsqueda con números de tono y la ü tras j, q, x, y.

**Architecture:**
- `js/lang/zh.js` declara ganchos opcionales: lo que se espera en cada modo, qué lee el dictado, las direcciones de la opción múltiple, los textos del Quiz y cómo se limpia una búsqueda.
- `js/lib/quiz.js` y `js/screens/quiz.js` usan esos ganchos. Sin ellos se comportan como hoy.
- `checkAnswer` del chino compara pinyin.

**Tech Stack:** JavaScript sin paso de compilación, `node --test`, ESLint y PWA con service worker.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-18-entrega-4b-chino-quiz-design.md` (más el diseño de la 4a y el principal).

## Global Constraints

- **TDD:** primero la prueba, verla fallar y después el código. Nunca se borran ni se debilitan pruebas.
- **Texto:** se escribe con `textContent` o `value`, nunca como HTML.
- **Estilo:** nombres en inglés y comentarios breves en español.
- **Commits:** pequeños y en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Frontera:** `js/lib` no importa `js/lang` (salvo `js/lib/lookup.js`).
- **Interfaz:** mobile-first y accesible: etiquetas, foco visible y botones de al menos 44 px.
- **Sin conexión:** `CACHE_VERSION = 'v39'`.
- **Francés, italiano y alemán:** con cualquiera de ellos activo, el Quiz queda idéntico a hoy: modos, textos, respuestas esperadas, resumen e historial.
- **Ganchos de `chinese`** (los nombres son definitivos):

  | Gancho | Valor |
  |---|---|
  | `quizModes` | se quita, así vuelven los tres modos |
  | `quizExpected(word, mode)` | `word.fields.pinyin` para `'write'` y `'dictation'` |
  | `dictationText(word)` | `word.term` |
  | `dictationNeedsExample` | `false` |
  | `choiceDirections` | `['to-es', 'from-es']` |
  | `normalizeQuery(text)` | `toToneMarks(text)` |
  | `quizTexts` | `{ choiceMode: 'Ves caracteres o un significado y eliges la respuesta.', writeName: 'Escribir el pinyin', writeMode: 'Ves el significado y escribes el pinyin con tonos.', dictationMode: 'Oyes una palabra en chino y escribes su pinyin.', answerLabel: 'Escribe el pinyin (puedes usar números: ni3 hao3)' }` |

- **Ajuste común:** «Exigir tonos» es el mismo `settings.requireAccents` de todos los idiomas. No hay cambio en lo que se guarda.
- **Historial:** se guarda igual que hoy (`mode: 'choice'`, sin dirección).

## Review Focus

1. **Responder `nihao`, `Ni3 Hao3`, `ni3hao3` o `nǐ hǎo` a 你好:** correcto sin aviso. `ni hao` da el aviso de tono. Prueba en la Tarea 1.
2. **Dictado en chino con palabras sin frase de ejemplo:** el modo está disponible si hay voz. Con un idioma que necesita ejemplos (francés), sigue como hoy. Prueba en la Tarea 2.
3. **Opción múltiple al revés con 行 xíng y 行 háng en la lista:** nunca salen dos opciones con los mismos caracteres. Prueba en la Tarea 2.
4. **Resumen del Quiz en chino tras un dictado fallado:** no muestra `undefined` y muestra «你好 · nǐ hǎo — hola». Prueba en la Tarea 3.
5. **Buscar `hao3` en Palabras:** encuentra 你好. Buscar `ni3` en francés no cambia nada. Prueba en la Tarea 1.

---

### Task 1: el chino compara pinyin, búsqueda con números y ü tras j, q, x, y

**Files:**
- Modify: `js/lang/zh.js`, `js/lib/words.js` (`filterWords`), `tests/lang-zh.test.js`, `tests/words.test.js`

**Interfaces:**
- Consume: `toToneMarks` y `stripTones` (en `js/lang/zh.js`); `normalizeAnswer` y `checkAnswer` (en `js/lib/answer-check.js`).
- Produce:
  - `chinese.checkAnswer(typed, expected, { requireAccents }) -> { correct, accentOnly, formHint? }`;
  - en `chinese`, los ganchos de Global Constraints;
  - `filterWords(words, filters, language)` llama `language.normalizeQuery?.(query) ?? query` antes de `searchKey`.

- [ ] **Paso 1: pruebas que fallan.**
  - **`chinese.checkAnswer`.** Usa `T = { requireAccents: false }` y `E = { requireAccents: true }`; lo esperado es `nǐ hǎo`, salvo donde se indica.

    | typed | opción | resultado |
    |---|---|---|
    | `nǐ hǎo` | E | `{ correct: true, accentOnly: false }` |
    | `ni3 hao3` | E | correcto sin aviso |
    | `Ni3Hao3` | E | correcto sin aviso |
    | `nihao` (con tonos: `nǐhǎo`) | E | correcto sin aviso |
    | `ni hao` | T | `{ correct: true, accentOnly: true, formHint: 'accent' }` |
    | `ni hao` | E | `{ correct: false, accentOnly: true, formHint: 'accent' }` |
    | `ni2 hao3` | T | aviso `'accent'` |
    | `ni3 hao` | T | aviso `'accent'` |
    | `wo3 hao3` | T | `{ correct: false, accentOnly: false }` |
    | `''` | T | `{ correct: false, accentOnly: false }` |
    | `lv4` (esperado `lǜ`) | E | correcto |
    | `lu:4` (esperado `lǜ`) | E | correcto |
    | `lu4` (esperado `lǜ`) | T | `{ correct: false, accentOnly: false }` |
    | `qu4` (esperado `qù`) | E | correcto |
    | `qü4` (esperado `qù`) | E | correcto |
    | `xi'an1` (esperado `xī'ān`) | T | aviso `'accent'` |

  - **`toToneMarks`:**
    - `qv4` → `qù`, `jv1` → `jū`, `xv2` → `xú`, `yv3` → `yǔ`;
    - `xue2` → `xué`, `lv4` → `lǜ`, `nv3` → `nǚ` (sin cambios).
  - **`validateWord` con `chinese`:** el pinyin `qv4` se guarda `qù`.
  - **Búsqueda:**
    - con `filterWords` y 你好 (`nǐ hǎo`), las consultas `hao3`, `ni3` y `ni3 hao3` lo encuentran;
    - con `french`, la consulta `ni3` sigue sin coincidir con una palabra francesa (`filterWords` sin el gancho queda igual).
  - **Ganchos:** `chinese.quizExpected(w, 'write') === w.fields.pinyin`, `chinese.dictationText(w) === w.term`, `chinese.choiceDirections` deepEquals `['to-es', 'from-es']`, `chinese.quizModes === undefined`, y `chinese.quizTexts` con los textos exactos.
- [ ] **Paso 2:** ejecutar `node --test tests/lang-zh.test.js tests/words.test.js`. Las pruebas nuevas deben fallar.
- [ ] **Paso 3: implementar.**
  - **`checkAnswer`.** `pinyinKey(text)` aplica, en orden: `toToneMarks`, NFC, minúsculas, `v` y `u:` a `ü`, `ü` a `u` tras j, q, x, y, y quita los espacios, apóstrofos, guiones y la puntuación de `normalizeAnswer`. Después:
    - si `pinyinKey` es igual en los dos, es correcto;
    - si es igual tras `stripTones`, es el aviso de tono;
    - si no, es incorrecto.
  - **`toToneMarks`:** en una sílaba que empieza por j, q, x o y, la `ü` pasa a `u` antes de poner la marca.
  - **Ganchos:** se añaden a `chinese` y se quita `quizModes`.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: el chino compara pinyin al responder y busca con números de tono`.

---

### Task 2: el Quiz (lógica) usa los ganchos del idioma

**Files:**
- Modify: `js/lib/quiz.js`, `tests/quiz.test.js`

**Interfaces:**
- Consume: los ganchos de la Tarea 1, que llegan como un objeto `language` cualquiera. `js/lib` no importa `js/lang`: las pruebas pueden importar `chinese` y `french` de `js/lang`, pero el código de `quiz.js` no.
- Produce (las firmas cambian; los parámetros nuevos son opcionales y sin ellos todo queda como hoy):
  - `modeStatus({ words, hasVoice, voiceAdjective, modes, languageName, needsExample = true })`: con `needsExample: false`, el dictado no exige frases de ejemplo.
  - `pickQuizWords({ words, cards, mode, random, count, needsExample = true })`: en el dictado filtra por ejemplo solo si `needsExample`.
  - `pickDirection(directions = ['to-es'], random) -> 'to-es' | 'from-es'`.
  - `buildChoiceOptions({ word, words, random, direction = 'to-es' })`:
    - con `'from-es'`, cada opción es `{ wordId, text: w.term, isCorrect }`;
    - las distractoras no repiten `term` ni el `term` correcto.
  - `expectedAnswer(word, mode, { language, direction = 'to-es' } = {})`:
    - en `'choice'`: `'to-es'` → `word.meaning` y `'from-es'` → `word.term`;
    - en los otros modos: `language?.quizExpected?.(word, mode)` y, si no existe, lo de hoy.
  - `dictationText(word, language)`: devuelve `language?.dictationText?.(word) ?? word.exampleTerm`.

- [ ] **Paso 1: pruebas que fallan en `tests/quiz.test.js`.**
  - **`modeStatus`:**
    - palabras sin ejemplo con `needsExample: false` y `hasVoice: true` → el dictado está disponible;
    - con `needsExample` por omisión → el mensaje de hoy (`MODE_MESSAGES.noExamples`).
  - **`pickQuizWords`** en el dictado con `needsExample: false` incluye palabras sin ejemplo.
  - **`pickDirection`:**
    - con `['to-es']` siempre da `'to-es'`;
    - con las dos direcciones y `random` falso que alterna 0.1 y 0.9 → `'to-es'` y luego `'from-es'`.
  - **`buildChoiceOptions` con `'from-es'`:**
    - con palabras 行 xíng / 行 háng / 好 / 你:
      - los textos son caracteres;
      - no hay dos opciones con el mismo texto;
      - una sola es correcta.
    - con `'to-es'`, el resultado es el mismo de hoy.
  - **`expectedAnswer`:**
    - `(w, 'choice', { direction: 'from-es' })` → `w.term`;
    - `(w, 'write', { language: chinese })` → el pinyin;
    - `(w, 'write')` → `w.term`, como hoy;
    - `(w, 'dictation')` → `w.exampleTerm`, como hoy.
  - **`dictationText`:**
    - `(w, chinese)` → `w.term`;
    - `(w, french)` → `w.exampleTerm`.
- [ ] **Paso 2:** ver fallar las pruebas.
- [ ] **Paso 3:** implementar las funciones con las firmas de arriba.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: la lógica del quiz admite dictado sin ejemplo, respuestas por idioma y opción múltiple al revés`.

---

### Task 3: la pantalla del Quiz en chino

**Files:**
- Modify: `js/screens/quiz.js`, `index.html` (solo si hace falta un elemento nuevo para el pinyin de cada opción), `css/styles.css` (mínimo), `tests/screen-texts.test.js`

**Interfaces:**
- Consume: la Tarea 2 (`pickDirection`, `buildChoiceOptions`, `expectedAnswer`, `dictationText` y los parámetros nuevos) y los ganchos de la Tarea 1. Ya existen `quizReading(language, word)` y `feedbackTitle(result, formHints)`.
- Produce (puras y exportadas):
  - `quizTexts(language)`: combina `language.quizTexts`. Con chino:
    - `modes.choice`, `modes.writeName`, `modes.write` y `modes.dictation` salen de `chinese.quizTexts`;
    - `answer.write` y `answer.dictation` son el `answerLabel`.

    Con francés, italiano y alemán, todo queda igual que hoy.
  - `failedSummary(language, { word, mode, typed, direction }) -> { question, answer, typed }`:
    - con lectura (chino):
      - `question` es «你好 · nǐ hǎo»;
      - `answer` es el significado si el modo es `'choice'` y la dirección `'to-es'`, los caracteres si es `'choice'` y `'from-es'`, y el pinyin en `'write'` y `'dictation'`;
    - sin lectura: lo mismo que hace hoy `failedItem`.

- [ ] **Paso 1: pruebas que fallan en `tests/screen-texts.test.js`.**
  - `quizTexts(chinese)` da los textos de Global Constraints.
  - `quizTexts(french)`, `quizTexts(italian)` y `quizTexts(german)` quedan iguales que hoy, con las pruebas existentes.
  - **`failedSummary`:**
    - `(chinese, { word: 你好, mode: 'dictation', typed: 'ni hao' })` → `{ question: '你好 · nǐ hǎo', answer: 'nǐ hǎo', typed: 'ni hao' }`;
    - `(chinese, { mode: 'choice', direction: 'from-es' })` → `answer: '你好'`;
    - `(french, …)` → lo de hoy.
- [ ] **Paso 2:** ver fallar las pruebas.
- [ ] **Paso 3: implementar en `quiz.js`.**
  - **Al empezar:**
    - `modeStatus` recibe `needsExample: language.dictationNeedsExample ?? true`;
    - `pickQuizWords` recibe lo mismo;
    - cada pregunta de opción múltiple elige su dirección con `pickDirection(language.choiceDirections, random)` y la guarda en la sesión y en el resultado.
  - **Pregunta `'from-es'`:**
    - el texto de la pregunta es el significado, sin `lang`;
    - `#quiz-prompt-listen` queda oculto;
    - las opciones son caracteres con `lang = language.htmlLang`.
  - **Tras responder `'from-es'`:**
    - cada opción muestra su pinyin en un `span.quiz-option-reading` con `lang="zh-Latn-pinyin"` y `textContent`;
    - `#quiz-feedback-listen` se ve si hay voz y lee `word.term`.
  - **Dictado:** la voz lee `dictationText(word, language)`.
  - **Campo de respuesta:**
    - con lectura, `lang="zh-Latn-pinyin"` y `autocapitalize="none"`;
    - la etiqueta sale de `texts.answer`.
  - **«Respuesta correcta»:** `expectedAnswer(word, mode, { language, direction })`.
  - **Línea de lectura:** `quizReading` se muestra en todos los modos cuando hay lectura.
  - **Ejemplo tras responder en chino:**
    - en el dictado, la frase de ejemplo y su traducción si existen;
    - si no existen, el bloque se oculta.
  - **Casilla «Exigir tonos»:** visible (`hasWriting` es verdadero porque `quizModes` ya no existe).
  - **Resumen:** `failedItem` usa `failedSummary`.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: el quiz en chino pide el pinyin, dicta la palabra y mezcla la opción múltiple`.

---

### Task 4: caché, README y verificación de punta a punta

- [ ] **Paso 1:** subir `CACHE_VERSION` a `'v39'`, junto con su prueba en `tests/precache.test.js`.
- [ ] **Paso 2:** README, en la sección de idiomas, en español sencillo:
  - el Quiz en chino con sus tres modos;
  - el aviso de tono y la casilla «Exigir tonos»;
  - la opción múltiple mezclada;
  - el límite del dictado (el cambio de tercer tono al hablar);
  - la búsqueda con números de tono.

  Se quita lo que decía «Llega pronto en chino.».
- [ ] **Paso 3:** commit con el mensaje `chore: caché v39 y README del quiz en chino`.
- [ ] **Paso 4 (controlador): recorrido en Chromium sin ventana, a 360 px.**
  1. **Desde `main` (v38)** con datos en los cuatro idiomas, actualizar a v39. Francés, italiano y alemán deben quedar idénticos, incluido el Quiz: modos, textos y una respuesta en «Escribir» y otra en «Dictado».
  2. **En chino:**
     - responder «Escribir» con `ni3 hao3`, `ni hao` y algo equivocado;
     - hacer un dictado;
     - responder la opción múltiple en las dos direcciones;
     - revisar el pinyin de las opciones, la casilla y el resumen;
     - buscar `hao3` en Palabras.
  3. **Sin conexión:** abrir el Quiz en los cuatro idiomas.
  4. **Consola:** 0 errores.
- [ ] **Paso 5:** revisión final de toda la rama, una ronda de arreglos e informe de cierre de 6 puntos.
