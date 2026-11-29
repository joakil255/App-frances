# Etapa 18, entrega 3: alemán — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** sumar el alemán como tercer idioma, con neutro, plural y aviso de mayúscula, sin cambiar nada del francés ni del italiano.

**Architecture:**
- Un módulo `js/lang/de.js` cumple el contrato de idioma.
- El núcleo y las pantallas aprenden tres cosas genéricas, que vienen del módulo:
  - un campo de texto en el formulario (`kind: 'text'`);
  - las opciones de género;
  - el tipo de aviso de forma (`formHint`).
- Francés e italiano dan exactamente los textos de hoy.

**Tech Stack:** JavaScript sin paso de compilación, `node --test`, ESLint, PWA con service worker.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-18-entrega-3-aleman-design.md` (y el diseño principal `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md`).

## Global Constraints

**Reglas del proyecto (CLAUDE.md)**
- TDD: primero la prueba, verla fallar, luego el código. Nunca se borran ni se debilitan pruebas.
- Todo texto del usuario o de un archivo importado se escribe con `textContent` o `value`, nunca como HTML.
- Nombres en inglés, comentarios breves en español y commits pequeños en español.
- Cada commit termina con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Pantalla para teléfono primero y accesible: etiquetas, foco visible y botones de al menos 44 px.
- Sin conexión: los archivos nuevos van a `PRECACHE_URLS` y `CACHE_VERSION` pasa a `'v36'`.

**Frontera entre núcleo e idiomas**
- `js/lib` no importa `js/lang`, salvo `js/lib/lookup.js` (`tests/lang-boundary.test.js`).

**Francés e italiano sin cambios**
- Con francés o italiano activos, todo texto visible queda idéntico a hoy, entre ellos:
  - «Correcto, pero ojo con el acento», «Solo te falló el acento» y «Exigir acentos»;
  - «Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.»;
  - las opciones del filtro: Todos, Masculino, Femenino y Sin género;
  - «Empieza con 100 palabras frecuentes de nivel A1 o añade las tuyas.»

**Valores fijos del alemán**
- **Identidad:** `code: 'de'`, `name: 'Alemán'`, `htmlLang: 'de'`, `voiceLang: 'de-DE'`, `adjectiveFem: 'alemana'` y `collator: new Intl.Collator('de', { sensitivity: 'base' })`.
- **`fieldKeys`:** `['gender', 'plural']`.
- **`formFields`:**
  - `{ key: 'gender', label: 'Género', kind: 'choice', options: [m Masculino, f Femenino, n Neutro, '' Sin género] }`;
  - `{ key: 'plural', label: 'Plural (opcional)', kind: 'text', display: 'Plural' }`.
- **CSV:** columnas `aleman, espanol, ejemplo_aleman, ejemplo_espanol, categoria, genero, plural, revisar`.
  - `genero` acepta `m`, `f`, `n`, `masculino`, `femenino`, `neutro` o vacío.
  - Si viene otra cosa: «El género debe ser m, f, n o estar vacío.»
- **Textos de la casilla:**
  - `exactLabel`: «Exigir diéresis, ß y mayúsculas»;
  - `exactHelp`: «Si no las exiges, «Hauser» por «Häuser» o «haus» por «Haus» cuenta como acierto, con un aviso.»
- **Nombres de los avisos (`formHints`):**
  - `{ accent: 'la diéresis o la ß', case: 'la mayúscula' }`;
  - en francés e italiano, `{ accent: 'el acento' }`.
- **Errores del formulario:**
  - sin artículo: «Con género, escribe el artículo: der (masculino), die (femenino) o das (neutro).»;
  - artículo que no calza: «`«${article}» es ${name}: cambia el género o el artículo.`», donde `name` es masculino, femenino o neutro;
  - sin mayúscula: «En alemán los sustantivos van con mayúscula: der Hund.»;
  - plural mal escrito: «El plural lleva «die» y mayúscula: die Häuser.»;
  - género inválido: «El género debe ser masculino, femenino, neutro o sin género.»
- **Mazo:** queda `deck: null` hasta que el usuario apruebe el mazo piloto. Después pasa a `{ url: 'data/de-deck.json', name: '20 palabras A1-A2' }` (con el número real).

## Review Focus

1. **Sustantivo sin género pero con artículo** (`die Eltern`, género vacío): se guarda sin error. Prueba en la Tarea 1.
2. **Respuesta con el artículo en mayúscula:**
   - `Der Hund` para `der Hund` es correcto y sin aviso;
   - `der hund` da el aviso de mayúscula;
   - `Essen` para `essen` da el aviso de mayúscula.

   Prueba en la Tarea 1.
3. **Importar un CSV alemán** con `genero` igual a `n` o `Neutro`, y con un plural que lleva comas entre comillas: llegan a `fields` bien. Prueba en la Tarea 1.
4. **El detalle de una palabra francesa** sigue mostrando «masculino · Comida» (y «sin género»), aunque ahora el texto sale de las opciones del idioma. Prueba en la Tarea 2.
5. **Editar una palabra alemana con plural:** el campo se rellena, y al borrarlo se guarda `plural: null`, no `''`. Prueba en la Tarea 2.

---

### Task 1: módulo `js/lang/de.js`, respuestas con mayúsculas y CSV

**Files:**
- Create: `js/lang/de.js`, `tests/lang-de.test.js`
- Modify: `js/lib/answer-check.js` (opción para conservar mayúsculas), `js/lang/fr.js`, `js/lang/it.js` (claves nuevas `formHints`, `exactLabel`, `exactHelp`), `tests/answer-check.test.js`, `tests/lang-fr.test.js`, `tests/lang-it.test.js`, `tests/transfer.test.js`

**Interfaces:**
- **Consumes:** `normalizeText`, `validateWord` (js/lib/words.js), `checkAnswer`, `normalizeAnswer` y `foldAccents` (js/lib/answer-check.js), y el contrato de `js/lang/it.js` como modelo.
- **Produces:**
  - `export const german`, con todo el contrato más `formHints`, `exactLabel` y `exactHelp`;
  - `french` e `italian` ganan `formHints: { accent: 'el acento' }`, `exactLabel: 'Exigir acentos'` y `exactHelp: 'Si no los exiges, «ete» por «été» cuenta como acierto, con un aviso.'`;
  - `normalizeAnswer(text, { keepCase = false } = {})`: con `keepCase` no pasa a minúsculas, y sin la opción queda igual que hoy;
  - `german.checkAnswer(typed, expected, { requireAccents })` devuelve `{ correct, accentOnly, formHint? }`, donde `formHint` es `'accent'` o `'case'`.
  - **No** se registra en `LANGUAGES` todavía: eso lo hace la Tarea 2.

- [ ] **Paso 1: pruebas que fallan en `tests/lang-de.test.js`**
  - **Metadatos:** los valores de Global Constraints, con `german.deck === null`.
  - **`normalizeTerm`:**
    - `'  Der   Hund '` → `'der Hund'`: artículo inicial en minúscula y espacios juntos;
    - `'Haus'` → `'Haus'`, se conserva la mayúscula;
    - NFC: `'Häuser'` → `'Häuser'`.
  - **`validateWord` con `german` y `lang: 'de'`:**
    - válidas:
      - `der Hund` m, `die Katze` f, `das Haus` n;
      - `die Eltern` sin género;
      - `essen` sin género;
      - `das Haus` con plural `die Häuser`;
    - errores exactos:
      - `Hund` m → error de `term` sin artículo;
      - `die Hund` m → `errors.gender` === `«die» es femenino: cambia el género o el artículo.`;
      - `das Hund` m → `… «das» es neutro …`;
      - `der hund` m → `errors.term` === «En alemán los sustantivos van con mayúscula: der Hund.»;
      - plural `Häuser` o `die häuser` → `errors.plural` === «El plural lleva «die» y mayúscula: die Häuser.»;
      - género `'x'` → error de género inválido.
  - **`cleanFields`:**
    - `{ gender: '', plural: '  ' }` → `{ gender: null, plural: null }`;
    - `{ gender: 'n', plural: 'Die  Häuser' }` → `{ gender: 'n', plural: 'die Häuser' }`.
  - **Duplicadas:**
    - `duplicateKey('der See') !== duplicateKey('die See')`;
    - `duplicateKey('die Weise') !== duplicateKey('weise')`;
    - `duplicateKey('Der Hund') === duplicateKey('der Hund')`;
    - `validateWord` rechaza `der Hund` si ya existe `der Hund` en alemán, pero no si existe en francés.
  - **`lemmaOf` y `sortKey`:**
    - `lemmaOf('der Hund', { gender: 'm' })` → `'Hund'`;
    - `lemmaOf('essen', { gender: null })` → `'essen'`;
    - `sortKey('das Auto')` → `'Auto'`.
  - **Búsqueda:** con `filterWords` (js/lib/words.js) y una palabra `{ term: 'die Straße', fields: { gender: 'f', plural: 'die Straßen' } }` y otra `{ term: 'das Haus', fields: { gender: 'n', plural: 'die Häuser' } }`, las búsquedas `strasse`, `straßen`, `hauser`, `haeuser` y `HÄUSER` encuentran la palabra correcta. El filtro de género `'n'` deja solo `das Haus`.
  - **`checkAnswer`** (tabla; `T = { requireAccents: false }`, `E = { requireAccents: true }`):

    | typed | expected | opción | resultado |
    |---|---|---|---|
    | `der Hund` | `der Hund` | T | `{ correct: true, accentOnly: false }` |
    | `Der Hund` | `der Hund` | E | correcto sin aviso |
    | `der hund` | `der Hund` | T | `{ correct: true, accentOnly: true, formHint: 'case' }` |
    | `der hund` | `der Hund` | E | `{ correct: false, accentOnly: true, formHint: 'case' }` |
    | `Essen` | `essen` | T | aviso `'case'` |
    | `die Haeuser` | `die Häuser` | E | correcto sin aviso |
    | `die Strasse` | `die Straße` | E | correcto sin aviso |
    | `die Hauser` | `die Häuser` | T | `{ correct: true, accentOnly: true, formHint: 'accent' }` |
    | `die Strase` | `die Straße` | E | `{ correct: false, accentOnly: true, formHint: 'accent' }` |
    | `die hauser` | `die Häuser` | T | aviso `'accent'` (gana la diéresis) |
    | `der Katze` | `die Katze` | T | `{ correct: false, accentOnly: false }` |
    | `''` | `der Hund` | T | `{ correct: false, accentOnly: false }` |
    | `der Hund.` | `der Hund` | E | correcto (se quita la puntuación) |

  - **CSV:**
    - `german.csv` tiene `term: 'aleman'`, `meaning: 'espanol'`, `exampleTerm: 'ejemplo_aleman'`, `exampleMeaning: 'ejemplo_espanol'` y los campos `genero` y `plural`;
    - en `tests/transfer.test.js`, importar con `readImport` y un registro que tenga `french`, `italian` y `german` este texto: cabecera `aleman,espanol,genero,plural` y las filas `das Haus,la casa,n,die Häuser` y `"die Straße",la calle,Femenino,"die Straßen, (pl.)"`. Resultado: `lang: 'de'`, géneros `'n'` y `'f'`, y la segunda fila con error de plural. Exportar con `exportCsv(words, german)` y volver a importar da los mismos `fields`.
  - **`normalizeAnswer(text, { keepCase: true })`** en `tests/answer-check.test.js`: conserva `Haus`, y sin la opción sigue igual (`haus`).
  - **`french` e `italian`** tienen los valores de `formHints`, `exactLabel` y `exactHelp` indicados en Interfaces.
- [ ] **Paso 2:** `node --test tests/lang-de.test.js tests/answer-check.test.js tests/transfer.test.js tests/lang-fr.test.js tests/lang-it.test.js`. Deben fallar las pruebas nuevas, por ejemplo porque no existe `js/lang/de.js`.
- [ ] **Paso 3:** escribir `js/lang/de.js` siguiendo `js/lang/it.js`.
  - **`checkAnswer`:**
    1. normalizar los dos lados con `normalizeAnswer(…, { keepCase: true })` y pasar a minúscula el artículo inicial (`der`, `die`, `das`);
    2. `translit` convierte `ä→ae ö→oe ü→ue ß→ss Ä→Ae Ö→Oe Ü→Ue ẞ→SS`;
    3. vacío → incorrecto;
    4. si son iguales tras `translit`, es correcto sin aviso;
    5. si son iguales tras `translit` y pasar a minúsculas, es aviso `'case'`;
    6. si son iguales tras pasar `ß→s`, `foldAccents` y pasar a minúsculas, es aviso `'accent'`. Así, `die hauser` por `die Häuser` no pasa el paso 5 y da aviso de diéresis, como fija la tabla;
    7. si no, es incorrecto.

    En los avisos, `correct` es `!requireAccents`.
  - **`searchTexts(word)`:** el plural y las formas `translit` de `term` y del plural, sin vacíos.
- [ ] **Paso 4:** sumar `formHints`, `exactLabel` y `exactHelp` a `fr.js` e `it.js`, y la opción `keepCase` a `normalizeAnswer`.
- [ ] **Paso 5:** `npm test` y `npm run lint`, con 0 fallos.
- [ ] **Paso 6:** commit con el mensaje `feat: módulo de idioma alemán (artículos, neutro, plural, mayúsculas y diéresis)`.

---

### Task 2: formulario, filtro, ficha y tarjeta por idioma; registrar el alemán

**Files:**
- Modify: `js/lang/index.js` (`LANGUAGES = [french, italian, german]`), `js/screens/vocabulary.js`, `js/screens/study.js`, `index.html`, `sw.js` (`'js/lang/de.js'` en `PRECACHE_URLS`, `CACHE_VERSION = 'v36'`), `tests/screen-texts.test.js`, `tests/precache.test.js`, `tests/lang-registry.test.js`

**Interfaces:**
- **Consumes:** `german` (Tarea 1) y `formFields` con `kind: 'choice'` o `'text'` (el campo `display` da la etiqueta corta para mostrar).
- **Produces** (funciones puras exportadas desde `js/screens/vocabulary.js`):
  - `genderFilterOptions(language) -> [{ value, label }]`: primero `{ value: 'all', label: 'Todos' }` y después las opciones del campo `gender`. El valor `''` pasa a `'none'`. Sin campo de género, devuelve `[]`;
  - `genderName(language, gender) -> string | null`: la etiqueta de la opción en minúsculas (`'masculino'`, `'neutro'`, y `'sin género'` para `null`). Sin campo de género, devuelve `null`;
  - `extraLines(language, word) -> [{ label, value }]`: un elemento por cada campo `kind: 'text'` con valor (`{ label: 'Plural', value: 'die Häuser' }`).
  - Cambio de `vocabStartText({ deck })`: con un nombre de la forma `N palabras NIVEL`, devuelve `Empieza con ${N} palabras frecuentes de nivel ${NIVEL} o añade las tuyas.`. Sin mazo, devuelve lo mismo que hoy.

- [ ] **Paso 1: pruebas que fallan en `tests/screen-texts.test.js`**
  - **`genderFilterOptions`:**
    - `french` e `italian` → `Todos/all`, `Masculino/m`, `Femenino/f`, `Sin género/none`, idéntico a `index.html:96-101`;
    - `german` agrega `Neutro/n` antes de `Sin género`.
  - **`genderName`:**
    - `genderName(french, 'm') === 'masculino'`;
    - `genderName(french, null) === 'sin género'`;
    - `genderName(german, 'n') === 'neutro'`.
  - **`extraLines`:**
    - una palabra francesa → `[]`;
    - alemana con plural → `[{ label: 'Plural', value: 'die Häuser' }]`;
    - alemana con `plural: null` → `[]`.
  - **`vocabStartText`:**
    - con `{ name: '100 palabras A1' }` → el texto francés de hoy;
    - con `{ name: '20 palabras A1-A2' }` → `Empieza con 20 palabras frecuentes de nivel A1-A2 o añade las tuyas.`
  - **`languageRegistry.codes()`** → `['fr', 'it', 'de']`.
  - **Precache:** incluye `js/lang/de.js`, y la versión es `v36`.
- [ ] **Paso 2:** ejecutar las pruebas y verlas fallar.
- [ ] **Paso 3: implementar en `vocabulary.js`**
  - el formulario dibuja los campos `kind: 'text'` como `div.field` con:
    - `label[for=form-<key>]`, con el texto `field.label`;
    - `input type=text id=form-<key> name=<key>`, con `lang` del idioma, `autocapitalize="none"`, `autocorrect="off"`, `spellcheck="false"`, `autocomplete="off"` y `aria-describedby=error-<key>`;
    - `p.field-error#error-<key>`, oculto;
  - `isChoice` solo vale para `kind: 'choice'`;
  - al abrir para editar, rellena el campo de texto;
  - el filtro `#vocab-gender` se arma con `genderFilterOptions`;
  - la ficha usa `genderName` y muestra `extraLines` en un `p.detail-extra` nuevo, debajo de `.detail-meta`, vacío y oculto si no hay líneas.
- [ ] **Paso 4: en `study.js`**, el reverso muestra `extraLines` en un `p.study-extra` nuevo, debajo de `.study-es`, oculto si no hay. Las etiquetas van en texto normal y el valor con el `lang` del idioma.
- [ ] **Paso 5:** registrar `german` en `LANGUAGES`, y actualizar `sw.js` y la prueba de precache.
- [ ] **Paso 6:** `npm test` y `npm run lint`, con 0 fallos.
- [ ] **Paso 7:** commit con el mensaje `feat: alemán en el selector, con neutro y plural en Palabras y Estudiar`.

---

### Task 3: Quiz con el aviso de mayúscula y la casilla por idioma

**Files:**
- Modify: `js/screens/quiz.js`, `tests/screen-texts.test.js`

**Interfaces:**
- **Consumes:** `language.formHints`, `language.exactLabel`, `language.exactHelp`, y el resultado `{ correct, accentOnly, formHint? }` de la Tarea 1.
- **Produces:** `export function feedbackTitle(result, formHints)`. El nombre del aviso es `formHints[result.formHint ?? 'accent']`.
  - Correcto con aviso: `Correcto, pero ojo con ${nombre}`.
  - Incorrecto con aviso: `Solo te falló ${nombre}`.
  - Sin aviso: `Correcto` o `Incorrecto`.

- [ ] **Paso 1: pruebas que fallan**
  - `feedbackTitle` con los hints de `french`:
    - `{ correct: true, accentOnly: true }` → «Correcto, pero ojo con el acento»;
    - `{ correct: false, accentOnly: true }` → «Solo te falló el acento»;
    - sin aviso → «Correcto» / «Incorrecto».
  - Con `german`:
    - `formHint: 'case'` → «Correcto, pero ojo con la mayúscula» / «Solo te falló la mayúscula»;
    - `'accent'` → «Solo te falló la diéresis o la ß».
  - `quizTexts(language)` agrega `exactLabel` y `exactHelp`: iguales a `index.html:222` y `index.html:224` con francés, e iguales con italiano.
- [ ] **Paso 2:** ver fallar las pruebas.
- [ ] **Paso 3: en `quiz.js`**
  - `initQuiz` pone `texts.exactLabel` en `label[for=quiz-require-accents]` y `texts.exactHelp` en `#quiz-accents-help`, con `textContent`;
  - el título del resultado usa `feedbackTitle(result, language.formHints)`;
  - el historial sigue guardando `accentOnly` como hoy.
- [ ] **Paso 4:** `npm test` y `npm run lint`, con 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: el quiz avisa la mayúscula en alemán y nombra la casilla por idioma`.

---

### Task 4: mazo piloto de alemán (punto de detención)

**Files:**
- Create: `docs/contenido/de-piloto.md`.
- Solo si el usuario lo aprueba: `data/de-deck.json`, `tests/de-deck.test.js`, y cambios en `js/lang/de.js` (`deck`), `sw.js` (`PRECACHE_URLS`) y `tests/lang-de.test.js`.

- [ ] **Paso 1:** escribir `docs/contenido/de-piloto.md` con el formato de `docs/contenido/it-piloto.md`, más una columna «Plural».
  - **Palabras:**
    - unas 20, A1 frecuente con algunas A2;
    - en Saludos, Personas, Casa, Comida y Verbos, 4 por categoría;
    - cada sustantivo con artículo, género y plural;
    - al menos un `der`, un `die`, un `das`, una palabra con diéresis y una con `ß`.
  - **Frases:** de ejemplo, naturales y cortas, en español de Chile y con «tú».
  - **REVISAR** en todo lo dudoso, con su motivo.
- [ ] **Paso 2:** commit con el mensaje `docs: mazo piloto de alemán para revisar`.
- [ ] **Paso 3: DETENERSE.** El controlador pide al usuario que lo revise y espera su respuesta.
- [ ] **Paso 4: si lo aprueba**
  1. Prueba que falla: `data/de-deck.json` es vocabulario JSON v3 con `lang: 'de'`; cada palabra pasa `validateWord` con `german`; no hay duplicadas; hay tantas palabras como en el documento, y `german.deck` deepEquals `{ url: 'data/de-deck.json', name: '<N> palabras A1-A2' }`.
  2. Generar el JSON desde el documento, poner `deck` y sumarlo a `PRECACHE_URLS`.
  3. Commit con el mensaje `feat: mazo inicial de alemán revisado`.
- [ ] **Paso 4 bis: si no lo aprueba**, aplicar sus correcciones y volver al paso 3.

---

### Task 5: README y verificación de punta a punta

**Files:** `README.md`

- [ ] **Paso 1:** en la sección de idiomas del README, sumar el alemán:
  - las reglas de artículos y género (`der/die/das`, neutro), el plural con `die`, la mayúscula del sustantivo;
  - `ae/oe/ue/ss`, el aviso de mayúscula y la casilla;
  - las columnas del CSV y el mazo.

  En español sencillo. Commit con el mensaje `docs: README con el alemán`.
- [ ] **Paso 2: recorrido del controlador** en Chromium sin ventana a 360 px, con el script de la entrega 2 adaptado.
  1. **Datos en `main`:** francés con mazo y 5 repasos, e italiano con 2 palabras. Luego actualizar a v36. Francés e italiano quedan idénticos.
  2. **Pasar a alemán:**
     - agregar `das Haus` n con plural `die Häuser`;
     - comprobar el rechazo de `der hund` m;
     - agregar `die Eltern` sin género;
     - filtrar por Neutro, buscar `haeuser`;
     - estudiar y ver el plural en el reverso;
     - en el Quiz «Escribir», responder `das haus`: debe salir «Solo te falló la mayúscula» o «Correcto, pero ojo con la mayúscula».
  3. **Volver a francés:** la casilla dice «Exigir acentos» y el filtro no tiene Neutro.
  4. **Copia:** con tres idiomas, restaurar una copia v7 y otra vieja.
  5. **Sin conexión:** recorrer los tres idiomas.
  6. **Consola:** 0 errores.
- [ ] **Paso 3:** revisión final de toda la rama, una ronda de arreglos e informe de cierre de 6 puntos.
