# Etapa 18, entrega 4a: chino para leer y pronunciar — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** sumar el chino mandarín con caracteres, pinyin y voz `zh-CN`, la pregunta del primer uso y el Quiz «Elegir», sin cambiar francés, italiano ni alemán.

**Architecture:**
- `js/lang/zh.js` cumple el contrato de idioma.
- El núcleo gana tres ganchos opcionales: `validateFields` recibe el ejemplo, existe `normalizeExample`, y `sortKey` recibe los campos.
- Las pantallas reciben piezas que el módulo activa: `reading`, `termLabel`/`searchLabel`, `formFields` con `hint` y `placement`, `quizModes` y `voiceAvoid`/`voiceAlternates`.
- Los idiomas que no las declaran se comportan como hoy.

**Tech Stack:** JavaScript sin paso de compilación, `node --test`, ESLint, PWA con service worker.

**Spec:** `docs/superpowers/specs/2026-11-29-etapa-18-entrega-4a-chino-lectura-design.md`, más el diseño principal `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md`.

## Global Constraints

**Reglas del proyecto**
- TDD: primero la prueba, verla fallar y luego el código. Nunca se borran ni se debilitan pruebas.
- Todo texto del usuario o de un archivo se escribe con `textContent` o `value`, nunca como HTML.
- Nombres en inglés y comentarios breves en español. Commits pequeños en español, terminados en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- La frontera se mantiene: `js/lib` no importa `js/lang` (salvo `js/lib/lookup.js`).
- Mobile-first y accesible: etiquetas, foco visible y botones de al menos 44 px. Para la pantalla nueva del primer uso se usa la skill frontend-design y `DESIGN.md`.
- Sin conexión: los archivos nuevos van a `PRECACHE_URLS`, y `CACHE_VERSION = 'v37'`.
- Con francés, italiano o alemán activos, todo texto, orden, campo y comportamiento queda idéntico a hoy.

**El chino (`js/lang/zh.js`)**
- **Identidad:**
  - `code: 'zh'`, `name: 'Chino'`, `htmlLang: 'zh-Hans'`, `voiceLang: 'zh-CN'`, `adjectiveFem: 'china'`;
  - `collator: new Intl.Collator('es', { sensitivity: 'base', numeric: true })`;
  - `fieldKeys: ['pinyin', 'examplePinyin']`;
  - el pinyin va con `lang="zh-Latn-pinyin"`.
- **Contrato:**
  - `reading: { term: 'pinyin', example: 'examplePinyin' }`;
  - `termLabel: 'Caracteres'`;
  - `searchLabel: 'Buscar por caracteres, pinyin o español'`;
  - `quizModes: ['choice']`;
  - `voiceAvoid: ['zh-HK', 'zh-MO', 'yue']`;
  - `voiceAlternates: ['cmn-CN', 'cmn-Hans-CN']`;
  - `deck: null` hasta que se apruebe el mazo; después, `{ url: 'data/zh-deck.json', name: '20 palabras HSK 1' }` (con el número real).
- **`formFields`:**
  - `{ key: 'pinyin', label: 'Pinyin', kind: 'text', hint: 'Puedes escribir números: ni3 hao3.' }`;
  - `{ key: 'examplePinyin', label: 'Pinyin del ejemplo', kind: 'text', placement: 'example' }`.
- **Errores:**
  - sin carácter chino: «Escribe la palabra en caracteres chinos.»;
  - sin pinyin: «Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.»;
  - sin pinyin del ejemplo: «Escribe el pinyin del ejemplo.»;
  - pinyin con caracteres no válidos: «El pinyin solo lleva letras, tonos (ā á ǎ à o 1 a 5) y espacios.»;
  - pinyin largo: «Máximo 200 caracteres.»;
  - pinyin del ejemplo sin ejemplo: `errors.exampleTerm` «Falta el ejemplo en chino.».
- **CSV:** `term: 'chino'`, `meaning: 'espanol'`, `exampleTerm: 'ejemplo_chino'`, `exampleMeaning: 'ejemplo_espanol'`, y campos `pinyin` → `pinyin` y `ejemplo_pinyin` → `examplePinyin`.
- **Avisos del Quiz** (para la 4b; no se ven en la 4a):
  - `formHints: { accent: 'el tono' }`;
  - `exactLabel: 'Exigir tonos'`;
  - `exactHelp: 'Si no los exiges, «ni hao» por «nǐ hǎo» cuenta como acierto, con un aviso.'`;
  - `checkAnswer` = el `checkAnswer` del núcleo.

**Textos de pantalla**
- Modo del Quiz no disponible: «Llega pronto en chino.» (en general, `Llega pronto en ${name.toLowerCase()}.`).
- Primer uso:
  - título «¿Qué idioma estudias?»;
  - botón «Empezar»;
  - nota «Puedes cambiarlo después en Progreso › Datos y copia.».

## Review Focus

1. **Un CSV con pinyin en números** (`ni3 hao3`, `lv4`): se importa con marcas (`nǐ hǎo`, `lǜ`). Prueba en la Tarea 1.
2. **Caracteres con espacios** (`你 好`) y un ejemplo con espacios: se guardan sin espacios. La puntuación ancha se conserva. Prueba en la Tarea 1.
3. **Teléfono con datos:**
   - si existe `app-frances`, **nunca** ve la pregunta, aunque falte `app-frances-lang`;
   - si `localStorage` está bloqueado, tampoco: la app sigue como hoy.

   Prueba en la Tarea 4.
4. **Solo hay voces `zh-HK` o `yue-HK`:** no hay voz china, y el dictado y el botón dicen «Este dispositivo no tiene voz china.». Con solo `zh-TW`, sí hay voz, marcada como no exacta. Prueba en la Tarea 2.
5. **Pinyin con tono neutro y `ü` sin número** (`ma5`, `ma`, `nü3`, `lu:4`): las marcas van bien y la `ü` se respeta. Prueba en la Tarea 1.

---

### Task 1: módulo `js/lang/zh.js` y ganchos del núcleo

**Files:**
- Create: `js/lang/zh.js`, `tests/lang-zh.test.js`
- Modify: `js/lib/words.js` (`cleanWord`, `validateWord`, `sortWords`), `sw.js` (`'js/lang/zh.js'`, `v37`), `tests/precache.test.js`, `tests/words.test.js`, `tests/transfer.test.js`

**Interfaces:**
- **Consumes:** `normalizeText`, `validateWord`, `filterWords`, `sortWords` (`js/lib/words.js`); `checkAnswer` (`js/lib/answer-check.js`); `js/lang/de.js` como modelo.
- **Produces:**
  - `export const chinese`, con todo el contrato de Global Constraints;
  - `export function toToneMarks(text: string) -> string`: convierte las sílabas con número a marcas y conserva mayúsculas y lo que no es una sílaba con número;
  - `export function stripTones(text: string) -> string`;
  - **en el núcleo:**
    - `language.validateFields(term, fields, { exampleTerm })`: el tercer argumento siempre se pasa, y los idiomas que no lo usan lo ignoran;
    - `cleanWord` usa `language.normalizeExample(input.exampleTerm)` si existe;
    - `sortWords` llama `language.sortKey(word.term, word.fields)`.
  - **No** se registra en `LANGUAGES` todavía (eso es la Tarea 3).

- [ ] **Paso 1: pruebas que fallan en `tests/lang-zh.test.js`**
  - **Metadatos y contrato:** los valores de Global Constraints, con `chinese.deck === null`.
  - **`toToneMarks`:**

    | entrada | salida |
    |---|---|
    | `ni3 hao3` | `nǐ hǎo` |
    | `xie4xie5` | `xièxie` |
    | `lv4` | `lǜ` |
    | `lu:4` | `lǜ` |
    | `lü4` | `lǜ` |
    | `nü3` | `nǚ` |
    | `ma5` | `ma` |
    | `ma` | `ma` |
    | `zhong1guo2` | `zhōngguó` |
    | `gou3` | `gǒu` |
    | `liu2` | `liú` |
    | `gui4` | `guì` |
    | `Ni3 hao3!` | `Nǐ hǎo!` |
    | `nǐ hǎo` | `nǐ hǎo` |
    | `ni6` | `ni6` (se deja igual; la validación lo rechaza) |

  - **`stripTones('nǐ hǎo')`** → `'ni hao'`; **`stripTones('lǜ')`** → `'lü'`.
  - **`validateWord` con `chinese` y `lang: 'zh'`:**
    - **válidas:**
      - `你好` con pinyin `nǐ hǎo`;
      - `你好` con pinyin `ni3 hao3`, que se guarda `nǐ hǎo`;
      - `谢谢` con `xie4xie5`;
      - una palabra con el ejemplo `我很好。`, `examplePinyin` `Wo3 hen3 hao3.` (que se guarda `Wǒ hěn hǎo.`) y traducción.
    - **errores exactos:**
      - `hello` → `errors.term`, sin caracteres chinos;
      - `你好` sin pinyin → `errors.pinyin`;
      - pinyin `ni hao 你` → `errors.pinyin`, caracteres no válidos;
      - pinyin de 201 caracteres → «Máximo 200 caracteres.»;
      - un ejemplo sin `examplePinyin` → `errors.examplePinyin`;
      - `examplePinyin` sin ejemplo → `errors.exampleTerm` «Falta el ejemplo en chino.».
    - **limpieza:**
      - `你 好` → `term === '你好'`;
      - el ejemplo `我 很 好 。` → `'我很好。'`;
      - `Nǐ Hǎo` como pinyin de la palabra → `'nǐ hǎo'`, en minúsculas.
  - **Duplicadas:**
    - `行` `xíng` y `行` `háng` no son duplicadas;
    - `你好` `nǐ hǎo` dos veces sí lo son;
    - una palabra china no choca con una francesa.
  - **`lemmaOf('你好', …)`** → `'你好'`.
  - **Búsqueda con `filterWords`:** `nihao`, `ni hao`, `nǐ hǎo`, `你好` y `hola` encuentran 你好 (pinyin `nǐ hǎo`, significado `hola`).
  - **Orden con `sortWords`:**
    - `妈 mā`, `麻 má`, `马 mǎ`, `骂 mà` y `吗 ma` quedan en ese orden;
    - `爱 ài` va antes que `你好 nǐ hǎo`.
  - **CSV en `tests/transfer.test.js`:** con un registro de los cuatro idiomas, importar la cabecera `chino,espanol,pinyin` con las filas `你好,hola,ni3 hao3` y `谢谢,gracias,` da `lang: 'zh'`, la primera fila válida con `pinyin: 'nǐ hǎo'` y la segunda con error de pinyin. Exportar con `exportCsv(words, chinese)` y volver a importar da los mismos `fields`.
  - **Francés, italiano y alemán:** en `tests/words.test.js`, `validateWord` y `sortWords` siguen dando lo mismo (una palabra de cada uno, ordenada con su `sortKey` de un solo argumento).
- [ ] **Paso 2:** ejecutar `node --test tests/lang-zh.test.js tests/words.test.js tests/transfer.test.js`. Deben fallar las nuevas.
- [ ] **Paso 3:** escribir `js/lang/zh.js` y los ganchos del núcleo.
  - **Algoritmo de `toToneMarks`:**
    - por cada sílaba `[A-Za-züÜvV:]+[1-5]`:
      1. `v` y `u:` pasan a `ü`;
      2. la marca va en `a`/`e` si están; si no, en la `o` de `ou`; si no, en la última vocal (`aeiouü`, sin distinguir mayúsculas);
      3. el tono 1–4 se aplica con la marca combinante (`̄`, `́`, `̌`, `̀`) y NFC;
      4. el 5 solo se quita.
  - **Clave de orden:** `stripTones(pinyin)` sin espacios ni apóstrofos, más un espacio y los tonos de cada sílaba (1–4, o 5 si no hay marca).
  - **`searchTexts`:** devuelve `[pinyin, pinyin sin espacios, apóstrofos ni guiones]`.
- [ ] **Paso 4:** sumar `js/lang/zh.js` a `PRECACHE_URLS` y subir `CACHE_VERSION` a `v37` (y su prueba).
- [ ] **Paso 5:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 6:** commit con el mensaje `feat: módulo de idioma chino (caracteres, pinyin con tonos, búsqueda y orden)`.

---

### Task 2: voz sin cantonés y Quiz por idioma

**Files:**
- Modify: `js/lib/speech.js` (`pickVoice`), `js/screens/voice.js`, `js/lib/quiz.js` (`modeStatus`), `js/screens/quiz.js`, `index.html` (una línea de lectura en la respuesta del Quiz), `tests/speech.test.js` (o el archivo donde hoy se prueba `pickVoice`), `tests/quiz.test.js`, `tests/screen-texts.test.js`

**Interfaces:**
- **Consumes:** `chinese.voiceAvoid`, `chinese.voiceAlternates`, `chinese.quizModes` y `chinese.reading` (Tarea 1).
- **Produces:**
  - `pickVoice(voices, voiceLang, { avoid = [], alternates = [] } = {}) -> { voice, exact } | null`. El orden es:
    1. local con `voiceLang` exacto;
    2. `voiceLang` exacto;
    3. una de `alternates`, que cuenta como exacta;
    4. cualquiera de la misma base (`zh` o la primera parte de cada alterno, como `cmn`), marcada no exacta.

    Nunca devuelve una voz cuyo `lang` (en minúsculas) empiece con alguno de `avoid`. Sin opciones, se comporta igual que hoy.
  - `hasVoice` y `playWord` pasan `{ avoid: language.voiceAvoid ?? [], alternates: language.voiceAlternates ?? [] }`.
  - `modeStatus({ words, hasVoice, voiceAdjective, modes = MODES, languageName })`: los modos que no están en `modes` quedan bloqueados con el motivo `Llega pronto en ${languageName.toLowerCase()}.`.
  - `quizReading(language, word) -> string | null`: los caracteres y el pinyin («你好 · nǐ hǎo») si el idioma tiene `reading`; si no, `null`.

- [ ] **Paso 1: pruebas que fallan.**
  - **`pickVoice`, con voces falsas `{ lang, localService }`:**
    - con `[yue-HK, zh-HK]` → `null`;
    - con `[zh-HK, zh-TW]` → `zh-TW`, `exact: false`;
    - con `[zh-TW, cmn-CN]` → `cmn-CN`, `exact: true`;
    - con `[zh-CN remota, zh-CN local]` → la local;
    - los casos de `fr-FR` de hoy siguen iguales.
  - **`modeStatus`:**
    - con `modes: ['choice']`, `languageName: 'Chino'` y palabras suficientes → `write` y `dictation` bloqueados con «Llega pronto en chino.», y `choice` disponible;
    - sin `modes` → igual que hoy.
  - **`quizReading`:**
    - `(chinese, 你好)` → `'你好 · nǐ hǎo'`;
    - `(french, …)` → `null`.
- [ ] **Paso 2:** verlas fallar.
- [ ] **Paso 3: implementar.** En `quiz.js`:
  - pasar `modes: language.quizModes` y `languageName: language.name`;
  - ocultar el campo de la casilla `#quiz-require-accents` y `#quiz-accents-help` cuando `language.quizModes` no incluye `write` ni `dictation`;
  - tras responder en «Elegir», mostrar `quizReading` en un `p#quiz-reading` nuevo (oculto si es `null`), con `textContent`. Los caracteres van con `lang="zh-Hans"` y el pinyin con `lang="zh-Latn-pinyin"`, en dos `span`.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: voz china sin cantonés y Quiz con modos por idioma`.

---

### Task 3: registrar el chino; formulario y lectura en Palabras y Estudiar

**Files:**
- Modify: `js/lang/index.js` (`LANGUAGES = [french, italian, german, chinese]`), `js/screens/vocabulary.js`, `js/screens/study.js`, `index.html`, `css/styles.css` (solo si hace falta), `tests/screen-texts.test.js`, `tests/lang-registry.test.js`

**Interfaces:**
- **Consumes:** `chinese.termLabel`, `chinese.searchLabel`, `chinese.reading` y los `formFields` con `hint` y `placement` (Tarea 1).
- **Produces** (puras, exportadas desde `vocabulary.js`):
  - `vocabTexts(language)`: usa `termLabel` y `searchLabel` si existen. Con fr, it y de da lo mismo de hoy.
  - `readingOf(language, word) -> { term: string|null, example: string|null }`.
  - `extraLines(language, word)`: deja fuera los campos de `language.reading`.
  - `fieldPlacement(field) -> 'lang' | 'example'`, con `'lang'` por omisión.

- [ ] **Paso 1: pruebas que fallan.**
  - **`vocabTexts(chinese)`:**
    - `term === 'Caracteres'`;
    - `search === 'Buscar por caracteres, pinyin o español'`;
    - `example === 'Ejemplo en chino (opcional)'`.
  - **`vocabTexts`** con `french`, `italian` y `german` queda igual que hoy.
  - **`readingOf(chinese, palabra)`** → `{ term: 'nǐ hǎo', example: 'Wǒ hěn hǎo.' }`. Con `german` → `{ term: null, example: null }`.
  - **`extraLines(chinese, palabra)`** → `[]`. Con `german` y plural, igual que hoy.
  - **`fieldPlacement`:** devuelve `'example'` para `examplePinyin` y `'lang'` para `pinyin` y para `plural`.
  - **Registro:** `languageRegistry.codes()` → `['fr', 'it', 'de', 'zh']`.
- [ ] **Paso 2:** verlas fallar.
- [ ] **Paso 3: implementar.**
  - **Formulario:**
    - los campos `placement: 'example'` van en un `div#form-example-fields` nuevo, justo después del campo del ejemplo;
    - un campo con `hint` lleva `p.hint#hint-<key>`, enlazado con `aria-describedby="hint-<key> error-<key>"`;
    - los campos de lectura llevan `lang="zh-Latn-pinyin"`.
  - **Lista de Palabras:** cada fila muestra `span.word-reading` con el pinyin, después de los caracteres.
  - **Ficha:** `p.detail-reading` bajo `#detail-fr` y `p.example-reading` bajo `.example-fr`.
  - **Estudiar, reverso:** `p.study-reading` (grande, según `DESIGN.md`) bajo `.study-fr`, y `p.study-example-reading` bajo `.study-example-fr`.
  - **Estudiar, anverso:** en chino → español muestra solo los caracteres, sin pinyin.
  - Todos los elementos nuevos van ocultos si no hay lectura, se llenan con `textContent` y llevan `lang="zh-Latn-pinyin"`.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: chino en el selector, con pinyin en Palabras y Estudiar`.

---

### Task 4: pregunta del primer uso

**Files:**
- Modify: `js/lib/lang-prefs.js`, `js/app.js`, `index.html`, `css/styles.css`, `tests/lang-prefs.test.js`
- Create: `js/screens/first-use.js` (en `PRECACHE_URLS`)

**Interfaces:**
- **Consumes:** `LANGUAGES`, `langPrefs.save` y `LANG_KEY`.
- **Produces:**
  - `needsFirstChoice(backend) -> boolean`: es `true` solo si `getItem('app-frances')` y `getItem(LANG_KEY)` son `null`. Si `getItem` lanza un error, devuelve `false`.
  - `initialWordsFor(code, initialWords) -> words`: con `'fr'` devuelve `initialWords`, y con otro idioma `[]`.
  - `initFirstUse({ root, languages, langPrefs, go, reload })` (en `js/screens/first-use.js`): dibuja los botones de opción, con Francés marcado por omisión. «Empezar» guarda el idioma, va a `#/aprende` y recarga. Si guardar falla, muestra el aviso de `storageMessage`.

- [ ] **Paso 1: pruebas que fallan.**
  - **`needsFirstChoice`:**
    - con un `backend` vacío → `true`;
    - con solo `app-frances` → `false`;
    - con solo `app-frances-lang` → `false`;
    - con un `getItem` que lanza → `false`.
  - **`initialWordsFor`:**
    - `('fr', X)` → `X`;
    - `('zh', X)` → `[]`.
- [ ] **Paso 2:** verlas fallar.
- [ ] **Paso 3: implementar.** En `app.js`:
  - antes de crear los almacenes, si `needsFirstChoice(backend)`, mostrar `section#screen-first-use` (título «¿Qué idioma estudias?», botón «Empezar» y la nota de Global Constraints), ocultar la navegación y no iniciar el resto;
  - si no hace falta la pregunta, todo sigue como hoy;
  - `createWordStore` recibe `initialWords: initialWordsFor(language.code, INITIAL_WORDS)`.

  El diseño de la pantalla se hace con la skill frontend-design y `DESIGN.md`: radios como en «Idioma que estudias», botones de al menos 44 px y foco visible.
- [ ] **Paso 4:** `npm test` y `npm run lint` dan 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: un teléfono nuevo pregunta qué idioma estudiar`.

---

### Task 5: mazo piloto de chino (punto de detención)

**Files:**
- Create: `docs/contenido/zh-piloto.md`.
- Solo si se aprueba: `data/zh-deck.json`, `tests/zh-deck.test.js`, y cambios en `js/lang/zh.js` (`deck`), `sw.js` y `tests/lang-zh.test.js`.

- [ ] **Paso 1:** escribir `docs/contenido/zh-piloto.md` con el formato de `docs/contenido/de-piloto.md`.
  - **Columnas:** Caracteres | Pinyin | Español | Ejemplo | Pinyin del ejemplo | Traducción | REVISAR.
  - **Contenido:**
    - unas 20 palabras de HSK 1, 4 por categoría (Saludos, Personas, Casa, Comida, Verbos);
    - caracteres simplificados y pinyin con marcas;
    - en el pinyin, el tono escrito y no el que cambia al hablar (`bù`, `yī`);
    - frases cortas y naturales.
  - **REVISAR** en lo dudoso, con su motivo.
  - **Al principio**, un párrafo que pida comparar cada tono con un diccionario, por ejemplo Pleco, antes de aprobar.
- [ ] **Paso 2:** commit con el mensaje `docs: mazo piloto de chino para revisar`.
- [ ] **Paso 3: DETENERSE.** El controlador pide la revisión y espera la respuesta.
- [ ] **Paso 4: si se aprueba.**
  - Primero, una prueba que falla: `data/zh-deck.json` es un vocabulario JSON v3 con `lang: 'zh'`, cada palabra pasa `validateWord` con `chinese`, no hay duplicadas, el número de palabras es el del documento y `chinese.deck` deepEquals `{ url: 'data/zh-deck.json', name: '<N> palabras HSK 1' }`.
  - Después, generar el JSON y sumarlo a `PRECACHE_URLS`.
  - Commit con el mensaje `feat: mazo inicial de chino revisado`.
- [ ] **Paso 4 bis:** si piden correcciones, aplicarlas y volver al paso 3. Si deciden no tener mazo, `deck` queda `null`.

---

### Task 6: README y verificación de punta a punta

- [ ] **Paso 1:** sumar el chino a la sección de idiomas del README:
  - caracteres, pinyin con números y lo que hace la búsqueda;
  - Estudiar y la voz;
  - el Quiz en la 4a;
  - el primer uso;
  - las columnas del CSV y el mazo.

  En español sencillo. Commit con el mensaje `docs: README con el chino`.
- [ ] **Paso 2: recorrido del controlador** en Chromium sin ventana, a 360 px.
  1. **En `main`:** francés con su mazo y repasos, más italiano y alemán con algunas palabras. Actualizar a v37: los tres quedan idénticos y no aparece la pregunta del primer uso.
  2. **Perfil nuevo:**
     - aparece «¿Qué idioma estudias?»;
     - eligiendo Chino, no hay palabras en francés;
     - agregar `你好` con `ni3 hao3` y ver `nǐ hǎo`;
     - buscar `nihao`;
     - estudiar: el anverso tiene solo los caracteres y el reverso el pinyin;
     - en el Quiz, «Elegir» funciona y muestra el pinyin, y «Escribir» y «Dictado» dicen «Llega pronto en chino.».
  3. **Copia, sin conexión y teclado:** con los cuatro idiomas, hacer una copia y restaurarla, navegar sin conexión y recorrer con el teclado. Debe haber 0 errores en la consola.
- [ ] **Paso 3:** revisión final de toda la rama, una ronda de arreglos e informe de cierre de 6 puntos.
