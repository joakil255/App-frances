# Etapa 18, entrega 1 — Núcleo de idiomas: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** separar el núcleo de las reglas del francés, pasar los datos al esquema 3, que admite varios idiomas, y mantener la app **igual para el francés**: mismos datos, mismo progreso y mismas pantallas.

**Arquitectura:**
- Las reglas propias del francés se mudan a `js/lang/fr.js`, un módulo con un contrato fijo. `js/lang/index.js` es el registro de idiomas.
- El núcleo (`js/lib/`) nunca importa `js/lang/`: recibe el módulo o el registro como parámetro, y una prueba vigila esa frontera.
- Las palabras pasan a `term/meaning/fields`; los ajustes del estudio, a una dirección genérica. Las migraciones guardan antes una copia intacta.
- La copia de seguridad v7 se restaura por idioma.

**Tecnología:** JavaScript sin paso de construcción, `node --test`, ESLint y `localStorage`. **Sin dependencias nuevas.**

**Diseño:** `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md`, secciones 5.1, 5.2, 5.3 y 5.8 (fila 1). Quien ejecute el plan debe leer las dos cosas.

**Rama:** `etapa-18-nucleo-idiomas`, creada desde `main` actualizado y después de unir la rama del diseño. Commits pequeños con mensajes en español, terminados con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Restricciones globales

- **Sin cambios visibles para francés.**
  - En `index.html` no cambian los nombres de campos (`name="fr"`, `name="es"`, `name="exampleFr"`, `name="exampleEs"`, `name="gender"`) ni los valores de los botones de dirección (`fr-es`, `es-fr`): las pantallas los traducen al modelo nuevo. Los formularios por idioma llegan en la entrega 2.
  - Ningún texto de la interfaz cambia mientras el registro tenga un solo idioma.
- **Las claves del navegador mantienen su nombre:** `app-frances`, `app-frances-study`, `app-frances-texts` y `app-frances-build`. La única clave nueva es `app-frances-lang`.
- **Los `id` de palabras y tarjetas no cambian.** Una tarjeta sigue siendo `idPalabra:fr-es` o `idPalabra:es-fr`.
- **TDD en toda la lógica:** prueba, verla fallar, código mínimo, verla pasar.
- **Ninguna prueba se borra ni se debilita.** Una prueba que use `fr/es` se reescribe al modelo nuevo **conservando su aserción**, y se anota en el informe. Al terminar, el total de pruebas es **≥ 1042** y `npm test` y `npm run lint` dan 0 fallos.
- **Se muestra con `textContent`**, nunca `innerHTML`.
- **Comentarios breves en español**; nombres de variables, funciones y archivos en inglés.
- **Service worker:** los archivos nuevos se suman a `PRECACHE_URLS` y `CACHE_VERSION` pasa de `'v33'` a `'v34'`.
- **No se cambia el comportamiento del servidor** ni se vuelve a publicar. Solo cambia la línea de importación de `server/src/lookup-normalize.js`.
- **Excepciones de la frontera:** archivos de las capas 2 y 3 que pueden importar `js/lang/fr.js`. Por ahora, solo `js/lib/lookup.js`. Cualquier otra excepción se anota en la prueba y en el informe.

## Decisiones de este plan (precisan el diseño)

1. **`js/lib/answer-check.js` se queda en el núcleo tal como está.** No tiene nada que perjudique a otros idiomas. `french.checkAnswer` lo usa por dentro. Alemán y chino tendrán su propia versión en sus entregas.
2. **Elegir la voz (`pickVoice`) y la lista `quizModes` del contrato** se dejan para las entregas 2 y 4, porque con un solo idioma no se usan. Hoy el contrato lleva `voiceLang` solo como dato.
3. **CSV:**
   - cada idioma nombra sus columnas: en francés son `frances, espanol, ejemplo_frances, ejemplo_espanol, genero`, iguales que hoy. Así un CSV exportado **indica su idioma** y el de francés no cambia ni un byte;
   - también se aceptan las columnas genéricas `palabra, significado, ejemplo, ejemplo_significado`, y esas van al idioma activo;
   - si un archivo trae las dos clases de columnas, mandan las del idioma y las genéricas aparecen en «columnas ignoradas».
4. **La copia v7 no guarda la lista de idiomas:** se calcula al leerla (idiomas de las palabras, de las tarjetas y del historial). Una copia sin ningún dato de un idioma no reemplaza ese idioma.
5. **Dirección del estudio:** `settings.direction` toma los valores `'to-es'` ("del idioma al español") y `'from-es'`. La dirección de una tarjeta sale de `directionOf(lang, setting)`. Como la dirección lleva el idioma, `newPerDay` queda contado por idioma sin más cambios.
6. **Elegir el idioma de un archivo importado:**
   - el vocabulario JSON v3 va al idioma que declara;
   - el JSON v1/v2 y el mazo `data/a1-deck.json` van a francés;
   - un CSV va al idioma de sus columnas, y uno con columnas genéricas va al idioma activo.
   - El texto "Se añadirán N palabras a Francés" se muestra **solo si el registro tiene más de un idioma**, para que la entrega 1 no cambie nada visible.

## Foco de revisión

Fallos que el diseño implica, que ninguna prueba normal cubre y que más pueden afectar a una persona. Cada uno lleva su prueba en la tarea indicada.

1. **Ajustes del estudio v1 tratados como dañados** (Tarea 4). Hoy, si `validateSettings` recibe `'fr-es'` cuando ya no es válido, el documento se considera roto y **se borra todo el progreso**. La v1 debe migrarse **antes** de validar.
2. **Palabras v2 con campos ausentes** (Tarea 2). Palabras antiguas sin `exampleFr`, `exampleEs` o `needsReview`, o con `gender` sin definir, migran a `''`, `''`, `false` y `null`, sin quedar inválidas ni perderse.
3. **Restaurar cuando lo guardado sigue en v2** (Tarea 5). Si falló el guardado de la migración, restaurar debe leer esa v2, convertirla y mezclarla, sin perder los idiomas que se conservan.
4. **Muchos datos** (Tarea 5). Mezclar una copia de 5000 palabras y 10 000 tarjetas con lo guardado tarda menos de 1 s y no pierde nada.
5. **Un archivo de un idioma que la app no tiene** (Tareas 3 y 5).
   - Un vocabulario JSON v3 con `lang: 'xx'` falla con un mensaje claro y no cambia nada.
   - Una copia v7 con un idioma desconocido falla con un mensaje que pide actualizar la app.

---

## Estructura de archivos

| Archivo | Responsabilidad |
|---|---|
| `js/lang/fr.js` (nuevo) | Reglas del francés. Exporta las funciones que hoy están en `words.js` (`normalizeFrenchWord`, `lemmaOf`, `duplicateKey`) y el módulo `french` con el contrato |
| `js/lang/index.js` (nuevo) | El registro: `LANGUAGES`, `getLanguage(code)` y `languageRegistry` |
| `js/lib/words.js` | Núcleo de las palabras: normalizar, validar con el módulo, buscar, ordenar y convertir el formato antiguo |
| `js/lib/storage.js` | Esquema 3 y migración de v1/v2 a v3 |
| `js/lib/transfer.js`, `js/lib/deck.js` | Importar y exportar JSON v3 y CSV por idioma |
| `js/lib/scheduler.js`, `js/lib/queue.js`, `js/lib/stats.js` | Dirección por idioma |
| `js/lib/study-storage.js` | Esquema 2 de los ajustes y migración |
| `js/lib/backup.js` | Copia v7 y restauración por idioma |
| `js/lib/lang-prefs.js` (nuevo) | El idioma activo de cada teléfono |
| `js/lib/lookup.js`, `server/src/lookup-normalize.js` | Pasan a importar de `js/lang/fr.js` |
| Pantallas `vocabulary`, `study`, `quiz`, `progress`, `learn`, `practice`, `word-card`, `backup` y `app.js` | Usan el modelo nuevo y el idioma activo |
| `tests/helpers/fake-language.js` (nuevo) | Un idioma de prueba (`'xx'`) que cumple el contrato, para probar el núcleo con dos idiomas |
| `tests/lang-fr.test.js`, `tests/lang-registry.test.js`, `tests/lang-boundary.test.js`, `tests/lang-prefs.test.js` (nuevos) | Pruebas de lo nuevo |

---

### Tarea 1: el módulo francés y el registro

**Archivos:**
- Crear: `js/lang/fr.js`, `js/lang/index.js`, `tests/lang-fr.test.js`, `tests/lang-registry.test.js` y `tests/helpers/fake-language.js`.
- Esta tarea **no modifica** `words.js`. Durante las tareas 1 y 2 el código francés existe dos veces; la Tarea 2 quita la copia vieja.

**Interfaces que produce:**
```
// js/lang/fr.js
export function normalizeFrenchWord(value: string): string     // igual que hoy
export function lemmaOf(fr: string, gender: 'm'|'f'|null): string   // igual que hoy (la usa el servidor)
export function duplicateKey(fr: string): string               // igual que hoy
export const french: Language

// Contrato Language (cada idioma lo cumple)
{
  code: 'fr', name: 'Francés', htmlLang: 'fr', voiceLang: 'fr-FR',
  collator: Intl.Collator,                       // new Intl.Collator('fr', { sensitivity: 'base' })
  fieldKeys: ['gender'],
  normalizeTerm(text): string,                   // = normalizeFrenchWord
  cleanFields(raw: object): object,              // { gender: 'm'|'f'|<otro valor tal cual>|null }; '' y undefined → null
  validateFields(term, fields): { [field]: message },   // claves 'term' o 'gender'
  lemmaOf(term, fields): string,                 // = lemmaOf(term, fields.gender)
  duplicateKey(term, fields): string,            // = duplicateKey(term)
  sortKey(term): string,                         // sin el artículo inicial
  searchTexts(word): string[],                   // textos extra para buscar; francés: []
  checkAnswer(typed, expected, { requireAccents }): { correct, accentOnly },   // = checkAnswer de answer-check.js
  csv: { term: 'frances', meaning: 'espanol', exampleTerm: 'ejemplo_frances', exampleMeaning: 'ejemplo_espanol',
         fields: [{ column: 'genero', key: 'gender', parse(value): { value, problem? }, format(value): string }] },
}

// js/lang/index.js
export const LANGUAGES: Language[]          // [french]
export function getLanguage(code): Language | null
export const languageRegistry = { get: getLanguage, codes: () => LANGUAGES.map((l) => l.code) }
```

- [ ] **Paso 1: escribir las pruebas que fallan.** `tests/lang-fr.test.js` **traslada cada caso francés** de `tests/words.test.js` (artículos, género, `l'`, apóstrofos, `lemmaOf`, `duplicateKey`, orden sin el artículo) al contrato. Por ejemplo:
  - `french.validateFields('maison', { gender: 'f' }).term === "Con género, escribe el artículo: le, la, l', les, un, une o des."`
  - `french.validateFields('le maison', { gender: 'f' }).gender === '«le» es masculino: cambia el género o el artículo.'`
  - `french.validateFields('les amis', { gender: 'm' })` no devuelve errores.
  - `french.lemmaOf("L’école", { gender: 'f' }) === 'école'` y `french.lemmaOf('un peu', { gender: null }) === 'un peu'`.
  - `french.duplicateKey('Le  Chat') === french.duplicateKey('le chat')`.
  - **Caso límite de acentos:** `french.duplicateKey('école') === french.duplicateKey('école')` (NFD frente a NFC).
  - `french.cleanFields({ gender: '' })` y `french.cleanFields({})` dan `{ gender: null }`.
  - `french.csv.fields[0].parse('masculino').value === 'm'`.
  - `french.csv.fields[0].parse('x').problem === 'El género debe ser m, f o estar vacío.'`

  `tests/lang-registry.test.js` comprueba que cada idioma de `LANGUAGES` tiene todas las claves del contrato con su tipo, que los `code` no se repiten, que `getLanguage('fr') === french` y que `getLanguage('xx') === null`.

  `tests/helpers/fake-language.js` exporta `fake`, con código `'xx'`, nombre `'Prueba'`, sin campos (`fieldKeys: []`), `normalizeTerm = normalizeText` y `duplicateKey = minúsculas`. También exporta `registryWith(...languages)`, que devuelve un objeto `{ get, codes }`. **El mismo test del contrato se ejecuta también sobre `fake`.**

- [ ] **Paso 2:** ejecutar `node --test tests/lang-fr.test.js tests/lang-registry.test.js`. Esperado: FAIL, porque el módulo no existe.
- [ ] **Paso 3:** crear `js/lang/fr.js` copiando la lógica francesa de `js/lib/words.js` (`ARTICLE`, `ARTICLE_GENDER`, los textos de error y `sortKey`) y `js/lang/index.js`. `fr.js` puede importar `normalizeText` de `../lib/words.js` y `checkAnswer` de `../lib/answer-check.js`.
- [ ] **Paso 4:** ejecutar las pruebas anteriores y después `npm test`. Esperado: PASS y 0 fallos en todo.
- [ ] **Paso 5:** commit con el mensaje `feat: módulo de idioma francés y registro de idiomas`.

---

### Tarea 2: palabras en el esquema 3 (núcleo, almacén y migración)

**Archivos:**
- Modificar: `js/lib/words.js`, `js/lib/storage.js`, `js/data/initial-words.js`, `js/lib/lookup.js` (`findInVocabulary` y `wordFromLookup`) y `server/src/lookup-normalize.js` (solo la línea 2: `import { lemmaOf } from '../../js/lang/fr.js';`).
- Pantallas que leen palabras: `vocabulary.js`, `quiz.js`, `study.js`, `progress.js`, `word-card.js`, `practice.js`, `learn.js` y `app.js`. Cambian `word.fr → word.term`, `word.es → word.meaning`, `exampleFr/exampleEs → exampleTerm/exampleMeaning` y `word.gender → word.fields.gender`. Las pantallas traducen los campos del formulario.
- Pruebas: `tests/words.test.js`, `tests/storage.test.js`, `tests/initial-words.test.js`, `tests/lookup.test.js`, `tests/a1-deck.test.js` y las demás que construyan palabras.

**Consume:** `french`, `languageRegistry` y `registryWith`, de la Tarea 1.

**Interfaces que produce:**
```
// js/lib/words.js (núcleo; no importa js/lang)
export function normalizeText(value): string                    // igual que hoy
export function searchKey(text): string                         // igual que hoy
export function fromLegacyWord(old): WordV3                     // v1/v2 (fr/es/…) → v3; lang 'fr'; ausentes → '' / false / null
export function validateWord(input, { language, existingWords = [], ownId = null }):
  { ok, errors: { term?, meaning?, exampleTerm?, exampleMeaning?, category?, lang?, gender?, … }, word }
export function sortWords(words, language): WordV3[]
export function filterWords(words, { query, category, gender }, language): WordV3[]   // gender mira fields.gender
export function categoriesOf(words, language): string[]
export function wordsOfLang(words, code): WordV3[]

// WordV3 = { id, lang, term, meaning, exampleTerm, exampleMeaning, category, needsReview, lemma, fields, createdAt, updatedAt }
// js/lib/storage.js
createWordStore(backend, { initialWords, languages, makeId, now })   // languages = { get(code), codes() }
```

- `validateWord`:
  - normaliza con `normalizeText` y usa `language.normalizeTerm` para `term`;
  - valida longitudes, obligatorios y el par ejemplo/traducción, con los mismos textos de hoy pero con las claves nuevas. Los textos que nombran el idioma usan `language.name.toLowerCase()`: «Escribe la palabra en francés.» sigue igual;
  - suma `language.validateFields`;
  - busca duplicadas **solo** entre `existingWords` del mismo `lang`, con `language.duplicateKey`;
  - fija `word.lemma = language.lemmaOf(term, fields)`;
  - si `language` es `null`, devuelve `errors.lang = 'Idioma no admitido.'`.
- `storage.js` pasa a `SCHEMA_VERSION = 3`:
  - un documento v1 o v2 (`schemaVersion ?? 1`) se convierte con `fromLegacyWord` y se recalcula `lemma`;
  - antes se escribe la copia intacta en `` `${STORAGE_KEY}-v${version}-${iso}` ``;
  - si falla, se mantiene `migrationError` como hoy;
  - `initialWords` ya viene en v3.
  - El mensaje de `saveWord` de "palabra que ya no está" usa la clave `term`.

- [ ] **Paso 1: escribir las pruebas que fallan.** Las de `words.test.js` y `storage.test.js` se reescriben al modelo nuevo **conservando cada aserción**. Además:
  - `fromLegacyWord({ id: 'a', fr: 'le chat', es: 'el gato', gender: 'm', createdAt: 't', updatedAt: 't' })` da `{ id: 'a', lang: 'fr', term: 'le chat', meaning: 'el gato', exampleTerm: '', exampleMeaning: '', category: '', needsReview: false, fields: { gender: 'm' }, createdAt: 't', updatedAt: 't' }` (**foco 2**: sin `exampleFr`, `needsReview` ni `category`).
  - Una palabra v2 con `gender: undefined` da `fields.gender === null`.
  - **Migración v2 → v3 con el mazo real:** se cargan las palabras de `data/a1-deck.json` como un documento v2 (con `id`, `createdAt`, `updatedAt`, `lang` y `lemma`). Después de `load()`:
    - los `id` y los textos son los mismos, uno por uno;
    - `schemaVersion === 3`;
    - existe una clave `app-frances-v2-…` idéntica al texto original;
    - una segunda llamada a `load()` no crea otra copia.
  - Si falla el guardado de la migración, `migrationError` es un `StorageError`, lo guardado sigue en v2 y las palabras en memoria ya son v3.
  - Las duplicadas son por idioma: con `registryWith(french, fake)`, guardar `{ lang: 'xx', term: 'le chat', … }` funciona aunque exista `le chat` en `fr`, y repetirla en `'xx'` falla.
  - `validateWord({ lang: 'zz', … }, { language: null })` da `errors.lang`.
  - `filterWords` con `gender: 'm'` filtra por `fields.gender`.
  - **Datos grandes:** `validateWord` contra 5000 palabras existentes sigue dando el resultado correcto.
- [ ] **Paso 2:** ejecutar `node --test tests/words.test.js tests/storage.test.js`. Esperado: FAIL.
- [ ] **Paso 3:**
  - implementar las funciones anteriores y **quitar** de `words.js` todo lo francés (`ARTICLE`, `normalizeFrenchWord`, `lemmaOf`, `duplicateKey`, `upgradeWord` y el collator `'fr'`);
  - actualizar a quienes llamaban a esas funciones: `lookup.js` importa de `../lang/fr.js`; `findInVocabulary(words, { lang, lemma, term })`; `wordFromLookup` devuelve v3 con `fields: { gender }`; y la línea del servidor;
  - pasar `initial-words.js` a v3;
  - en `app.js`, crear el almacén con `languages: languageRegistry`;
  - renombrar los campos en las pantallas. `vocabulary.js` traduce `form.elements.fr` y los demás a `term` y sus pares, y las claves de error `term`/`meaning`/… vuelven a sus `error-fr`/`error-es` de siempre.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después `npm start`, abrir `http://localhost:8000/`, cargar el mazo A1, crear, editar y borrar una palabra, y buscar «ecole». Debe funcionar igual que antes.
- [ ] **Paso 5:** commit con el mensaje `feat: palabras en el esquema 3 con migración que conserva el francés`.

---

### Tarea 3: importar y exportar por idioma

**Archivos:**
- Modificar: `js/lib/transfer.js`, `js/lib/deck.js` y `js/screens/vocabulary.js`.
- Pruebas: `tests/transfer.test.js`, `tests/deck.test.js` y `tests/a1-deck.test.js`.

**Consume:** `validateWord`, `fromLegacyWord`, `sortWords` y `searchKey`, de la Tarea 2; el contrato `csv`, de la Tarea 1.

**Interfaces que produce:**
```
readImport(text, fileName, { activeLang, languages }): { fatal, rows, ignoredColumns, lang }
planImport(rows, existingWords, language): { newWords, duplicates, invalid }   // duplicadas solo del mismo lang
exportJson(words, now, language): string      // { format: 'app-frances-vocabulario', version: 3, lang, exportedAt, words: [{ term, meaning, exampleTerm, exampleMeaning, category, needsReview, fields, lemma }] }
exportCsv(words, language): string
loadDeck(fetchImpl, { url, activeLang, languages })
```

- **JSON:**
  - v1/v2: cada palabra pasa por `fromLegacyWord` y `lang = 'fr'`;
  - v3: `languages.get(data.lang)` debe existir; si no, `fatal: 'Este archivo es de un idioma que la app no tiene.'` (**foco 5**).
- **CSV:**
  - se busca en el encabezado la columna `term` de cada idioma registrado (`frances`, …). La que aparece decide el idioma;
  - si no hay ninguna pero está `palabra`, se usa el idioma activo con las columnas genéricas `palabra, significado, ejemplo, ejemplo_significado`;
  - `categoria` y `revisar` son comunes a todos;
  - si falta la columna de palabra, el mensaje dice `Faltan las columnas: frances, espanol.` (el idioma activo).
- **Exportar CSV en francés:** **idéntico byte a byte** al de hoy.

- [ ] **Paso 1: escribir las pruebas que fallan.** Las pruebas actuales de `transfer.test.js` se pasan a la firma nueva conservando sus aserciones. Además:
  - el texto de `exportCsv` en francés es igual a una cadena fija con el encabezado `frances,espanol,ejemplo_frances,ejemplo_espanol,categoria,genero,revisar`;
  - un CSV antiguo importa a `lang: 'fr'`, aunque el idioma activo sea `'xx'` (con `registryWith(french, fake)`);
  - un CSV con `palabra,significado` va al idioma activo;
  - un CSV con `frances` y `palabra` va a `fr`, y `ignoredColumns` incluye `palabra`;
  - un JSON v3 con `lang: 'xx'` en un registro sin `xx` devuelve el mensaje fatal;
  - un JSON v2 importa a `fr`;
  - ida y vuelta `exportJson → readImport → planImport` da las mismas palabras;
  - `loadDeck` del mazo A1 da `lang: 'fr'`;
  - `planImport` no marca como duplicada una palabra igual de otro idioma.
- [ ] **Paso 2:** ejecutar `node --test tests/transfer.test.js tests/deck.test.js tests/a1-deck.test.js`. Esperado: FAIL.
- [ ] **Paso 3:** implementar. `vocabulary.js` pasa `{ activeLang, languages }` y usa el `lang` que devuelve `readImport` para `planImport`. El aviso "Se añadirán N palabras a ‹Nombre›." solo aparece si `languages.codes().length > 1`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, en la app: exportar CSV y JSON, borrar 2 palabras, importar el JSON y ver que vuelven.
- [ ] **Paso 5:** commit con el mensaje `feat: importar y exportar vocabulario por idioma (JSON v3, CSV por idioma)`.

---

### Tarea 4: estudio con dirección por idioma (ajustes v2, cola y estadísticas)

**Archivos:**
- Modificar: `js/lib/scheduler.js`, `js/lib/study-storage.js`, `js/lib/queue.js`, `js/lib/stats.js` y las pantallas `study.js`, `quiz.js`, `progress.js`, `learn.js` y `practice.js`.
- Pruebas: `tests/study-storage.test.js`, `tests/queue.test.js`, `tests/stats.test.js`, `tests/scheduler-*.test.js`.

**Interfaces que produce:**
```
// scheduler.js
export const DIRECTION_SETTINGS = ['to-es', 'from-es']
export function directionOf(lang, setting): string          // ('fr','to-es') → 'fr-es'; ('fr','from-es') → 'es-fr'
export function directionsOf(lang): [string, string]        // ['fr-es', 'es-fr']
export function langOfDirection(direction): string | null   // 'fr-es' → 'fr'; 'es-de' → 'de'; 'x' → null
// study-storage.js
export function langOfEntry(entry): string                  // entry.lang ?? langOfDirection(entry.direction) ?? 'fr'
export function migrateSettings(old): settings              // 'fr-es' → 'to-es', 'es-fr' → 'from-es'; el resto igual
// queue.js
buildQueue({ words, cards, settings, today, lang }), countDueOn({ words, cards, settings, date, lang })   // solo palabras de lang
// stats.js
wordStates({ words, cards, algorithm })   // usa directionsOf(word.lang)
```

- `study-storage.js` pasa a `SCHEMA_VERSION = 2` y `DEFAULT_SETTINGS.direction = 'to-es'`.
  - `load()` con un documento v1: **primero** convierte los ajustes con `migrateSettings` y **después** valida.
  - Si es válido, escribe la copia `` `${STUDY_KEY}-v1-${iso}` `` y luego la v2. Si falla, devuelve `migrationError` y conserva lo migrado en memoria, igual que las palabras.
  - Solo un documento que sigue inválido tras migrar pasa a la copia de datos dañados.
- **Historial:**
  - las entradas nuevas del estudio y del quiz suman `lang: language.code`;
  - las antiguas no se tocan.
- **Pantallas:**
  - `study.js` traduce los botones `fr-es` y `es-fr` a `to-es` y `from-es`;
  - sus nombres de dirección se arman como `` `${language.name} → español` `` y `` `Español → ${language.name.toLowerCase()}` ``, lo que da los mismos textos de hoy;
  - `frenchFront` pasa a `item.direction === directionOf(lang, 'to-es')`.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - **Foco 1:** un documento de estudio v1 real, con `settings.direction: 'es-fr'`, tarjetas e historial, se carga. Resultado:
    - `settings.direction === 'from-es'`;
    - tarjetas e historial idénticos;
    - `corruptBackupKey === null`;
    - existe `app-frances-study-v1-…` igual al original.
  - Si falla el guardado de la migración, `migrationError` es un `StorageError`, lo guardado sigue en v1 y la memoria ya está migrada.
  - Un documento v1 con `direction: 'zz'` sigue yendo a datos dañados, como hoy.
  - `directionOf`, `directionsOf` y `langOfDirection` con sus ejemplos de arriba, más `langOfDirection('fr-es-x') === null`.
  - `langOfEntry({ kind: 'quiz' }) === 'fr'` y `langOfEntry({ direction: 'es-xx' }) === 'xx'`.
  - **`newPerDay` por idioma:** con 10 palabras `fr` y 10 `xx`, `newPerDay: 3` y 3 tarjetas `fr` presentadas hoy, la cola de `xx` todavía ofrece 3 nuevas y la de `fr` ninguna.
  - `buildQueue` con `lang: 'fr'` ignora las palabras `xx`.
  - `wordStates` cuenta una palabra `xx` con sus tarjetas `xx-es` y `es-xx`.
- [ ] **Paso 2:** ejecutar `node --test tests/study-storage.test.js tests/queue.test.js tests/stats.test.js`. Esperado: FAIL.
- [ ] **Paso 3:** implementar y actualizar a quienes llaman (pantallas y `progress.js`) para que pasen `lang: language.code`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, en la app: estudiar 3 tarjetas en cada dirección, hacer un quiz y abrir Progreso. Deben verse las mismas cifras que antes del cambio, más las nuevas.
- [ ] **Paso 5:** commit con el mensaje `feat: dirección de estudio genérica y cola por idioma, con migración de ajustes`.

---

### Tarea 5: copia de seguridad v7 y restauración por idioma

**Archivos:**
- Modificar: `js/lib/backup.js` y `js/screens/backup.js`.
- Pruebas: `tests/backup.test.js`.

**Consume:** `fromLegacyWord`, `validateWord`, `migrateSettings`, `langOfDirection` y `langOfEntry`.

**Interfaces que produce:**
```
export const BACKUP_VERSION = 7
buildBackup({ words, study, texts, build, now }): string     // words en v3
readBackup(text, languages): { fatal, backup, summary }      // backup.langs: string[] calculado (v1–v6 → ['fr'])
mergeBackup(current: { words, study }, backup): { ok: true, words, study } | { ok: false, reason: 'idClash' }
restoreBackup(backend, backup, languages): void              // lanza StorageError (como hoy) o BackupConflictError
restoreWarning({ texts, build, langs, keptLangs, languages }): string
BACKUP_ERRORS.unknownLang = 'La copia tiene un idioma que esta versión de la app no conoce. Actualiza la app y vuelve a intentarlo.'
BACKUP_ERRORS.idClash = 'La copia tiene palabras que chocan con las de otro idioma. No se cambió nada.'
```

- **`readBackup`:**
  - v1–v6: las palabras pasan por `fromLegacyWord`, `study.settings` por `migrateSettings`, y las tarjetas se validan con la dirección antigua;
  - v7: cada palabra se valida con su módulo (idioma desconocido → `unknownLang`, **foco 5**), las tarjetas con `langOfDirection` registrado y `card.id === cardIdOf(card.wordId, card.direction)`, y las duplicadas por `(lang, duplicateKey)`;
  - `langs` = idiomas de las palabras, de las tarjetas y del historial (`langOfEntry`).
- **`restoreBackup`:**
  - lee lo guardado **convirtiéndolo** si sigue en v2 (palabras) o v1 (estudio) (**foco 3**). Si no se puede leer, lo toma como vacío;
  - mezcla con `mergeBackup`: conserva las palabras de idiomas que no están en `backup.langs`, sus tarjetas (por `langOfDirection`) y su historial (por `langOfEntry`), y agrega lo de la copia. Los ajustes vienen de la copia;
  - historias y frases, como hoy;
  - escribe con la misma vuelta atrás de hoy si una escritura falla.
- **`restoreWarning`:**
  - si `keptLangs` está vacío, devuelve **exactamente el texto de hoy**;
  - si no, inserta después de la primera frase `` `Idiomas que se reemplazan: ${nombres}. ${nombresConservados} no se ${n === 1 ? 'toca' : 'tocan'}.` `` (los nombres unidos con «, » y « y »).
- **`backup.js` (pantalla):** pasa `languageRegistry` y calcula `keptLangs`, los idiomas guardados que no están en `backup.langs`. Si aparece `BackupConflictError`, muestra `BACKUP_ERRORS.idClash` y no cambia nada.

- [ ] **Paso 1: escribir las pruebas que fallan.** Las pruebas actuales pasan a la firma nueva conservando sus aserciones; las de restaurar una v6 siguen dando lo mismo en francés. Además, con `registryWith(french, fake)`:
  - con `fr` y `xx` guardados, restaurar una v6 reemplaza solo `fr` y deja idénticos las palabras, las tarjetas `xx-es`/`es-xx` y el historial `xx`;
  - con `fr` y `xx` guardados, restaurar una v7 que solo trae `xx` deja `fr` intacto;
  - con palabras guardadas en v2 (migración fallida) y `xx` ausente, restaurar una v6 funciona (**foco 3**);
  - una palabra conservada con el mismo `id` que una de la copia da `mergeBackup → { ok: false, reason: 'idClash' }` y no se escribe nada;
  - una v7 con `lang: 'zz'` devuelve `fatal === BACKUP_ERRORS.unknownLang`;
  - `buildBackup → readBackup` en ida y vuelta da los mismos datos y `langs: ['fr', 'xx']`;
  - `restoreWarning` con `keptLangs: ['xx']` incluye `Idiomas que se reemplazan: Francés. Prueba no se toca.`, y con `keptLangs: []` es igual al texto de hoy;
  - **datos grandes (foco 4):** `mergeBackup` con 5000 palabras y 10 000 tarjetas termina en menos de 1000 ms y conserva todas las cantidades;
  - si falla la segunda escritura de la restauración, todas las claves quedan como estaban.
- [ ] **Paso 2:** ejecutar `node --test tests/backup.test.js`. Esperado: FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: copia de seguridad v7 que restaura solo los idiomas que trae`.

---

### Tarea 6: idioma activo, frontera del núcleo y caché

**Archivos:**
- Crear: `js/lib/lang-prefs.js`, `tests/lang-prefs.test.js` y `tests/lang-boundary.test.js`.
- Modificar: `js/app.js` y las pantallas que reciben el idioma, `sw.js`, `README.md` (la sección de formatos y versiones de datos) y `tests/precache.test.js` y `tests/sw.test.js` si fijan la versión.

**Interfaces que produce:**
```
export const LANG_KEY = 'app-frances-lang'
createLangPrefs(backend, { codes: string[], fallback: string }): { load(): string, save(code): void }
// load nunca lanza: si falta, está dañado o es un código desconocido → fallback
// save lanza StorageError (toStorageError), como voice-settings
```

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - `lang-prefs.test.js`:
    - sin valor guardado, `load()` da `'fr'`;
    - después de `save('xx')`, `load()` da `'xx'`;
    - con un valor dañado (`'{'`) o desconocido (`'zz'`) da `'fr'`;
    - si `getItem` lanza, da `'fr'`;
    - `save` con la memoria llena lanza un `StorageError` con `code: 'quota'`.
  - `lang-boundary.test.js` lee cada `js/lib/*.js` y busca imports de `../lang/` o `../screens/`. Solo `js/lib/lookup.js` puede importar `../lang/fr.js`, y la prueba lista esa excepción. Además ningún `js/lang/*.js` importa de `../screens/`.
- [ ] **Paso 2:** ejecutar `node --test tests/lang-prefs.test.js tests/lang-boundary.test.js`. Esperado: FAIL en `lang-prefs` (no existe). Si `lang-boundary` ya pasa, se demuestra que detecta una violación con un archivo de prueba temporal fuera del repo, o con una función pura que reciba el texto del archivo.
- [ ] **Paso 3:**
  - crear `lang-prefs.js`;
  - en `app.js`, `const language = getLanguage(langPrefs.load())` con `codes` y `fallback: 'fr'`, pasado a las pantallas en lugar del `'fr'` fijo. Las pantallas filtran con `wordsOfLang`;
  - la copia de seguridad **no** incluye `app-frances-lang`;
  - en `sw.js`, sumar `js/lang/fr.js`, `js/lang/index.js` y `js/lib/lang-prefs.js` a `PRECACHE_URLS` y poner `CACHE_VERSION = 'v34'`;
  - en `README.md`, actualizar los formatos: palabras esquema 3, estudio esquema 2, copia v7, vocabulario JSON v3 y la clave `app-frances-lang`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos y total ≥ 1042.
- [ ] **Paso 5:** commit con el mensaje `feat: idioma activo por teléfono y prueba de frontera del núcleo; caché v34`.

---

### Tarea 7: verificación de punta a punta con datos reales

Sin código nuevo. Si algo falla, se vuelve a la tarea responsable con superpowers:systematic-debugging.

- [ ] **Paso 1: preparar los datos de partida en `main`.**
  - Hacer `git stash` si hay algo pendiente, cambiar a `main` y ejecutar `npm start`.
  - En Chrome, con una ventana de incógnito y un ancho de 360 px, abrir `http://localhost:8000/` y llegar desde Inicio a cada pantalla, tocando como en el teléfono.
  - Cargar el mazo A1, estudiar 5 tarjetas en `fr-es` y 2 en `es-fr`, hacer un quiz de 10 preguntas, crear una palabra propia y guardar una copia de seguridad (v6).
  - Anotar las cifras de Progreso.
- [ ] **Paso 2: migrar.** Cambiar a `etapa-18-nucleo-idiomas` **sin borrar** el almacenamiento, recargar y aceptar la actualización. Comprobar:
  - las mismas palabras, cifras de Progreso y tarjetas pendientes;
  - en `localStorage`, las claves `app-frances-v2-…` y `app-frances-study-v1-…` y `schemaVersion` 3 y 2;
  - en la consola, ningún error.
- [ ] **Paso 3: usar.** Estudiar 1 tarjeta más, exportar el CSV y comparar su encabezado con el de `main`, que debe ser idéntico. Guardar una copia v7.
- [ ] **Paso 4: restaurar.** Restaurar la copia v6 del paso 1. Debe mostrar el aviso de siempre, volver a las cifras del paso 1 y no dar errores. Restaurar después la v7, que debe volver a las cifras del paso 3.
- [ ] **Paso 5: sin conexión.** En DevTools, ir a Network y marcar Offline. Recargar y recorrer Palabras, Estudiar, Quiz y Progreso: todo debe funcionar.
- [ ] **Paso 6:** releer el diff completo (`git diff main...HEAD`) buscando errores, código sobrante y cosas que no se pidieron. Después, solicitar la revisión del código (superpowers:requesting-code-review) y escribir el informe de cierre de 6 puntos de `CLAUDE.md`, con los comandos y su salida real y la lista de pruebas reescritas.
