# Etapa 18, entrega 2: italiano y elección de idioma (plan de implementación)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** agregar el italiano como segundo idioma, con un selector de idioma en Ajustes y una etiqueta del idioma en Aprende. Todas las pantallas de la capa 1 se adaptan al idioma activo. Para quien usa solo francés, nada cambia, salvo el nuevo bloque en Ajustes.

**Arquitectura:**
- `js/lang/it.js` cumple el mismo contrato que `js/lang/fr.js`.
- El contrato suma `formFields`, `adjectiveFem` y `deck`.
- El núcleo (`js/lib`) recibe el módulo como parámetro y nunca importa `js/lang` (la prueba de frontera sigue vigente).
- Las pantallas leen el idioma activo desde `app.js`.
- Al cambiar de idioma se guarda la preferencia y la página se recarga.

**Tecnología:** JavaScript sin paso de construcción, `node --test`, ESLint y `localStorage`. Sin dependencias nuevas.

**Diseño:** `docs/superpowers/specs/2026-11-29-etapa-18-entrega-2-italiano-design.md`, que complementa `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md` (§5.4 Italiano, §5.6, nota del §5.8). Quien ejecute el plan lee los dos.

**Rama:** `etapa-18-italiano`, que ya tiene el diseño. Commits pequeños, con mensajes en español, que terminan en `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Restricciones globales

- **Con solo francés en uso, nada visible cambia**, salvo el bloque "Idioma que estudias" en Progreso → Datos y copia → Ajustes. "En uso" sigue la regla de la Tarea 2.
- **Se mantiene R4:** el documento de estudio se sigue guardando con `schemaVersion` 1 y `direction` `'fr-es'`/`'es-fr'`, aunque el idioma activo sea el italiano. Esos valores significan "del idioma al español" y "del español al idioma".
- **Textos fijos**, que se copian tal cual:
  - selector: `Idioma que estudias`;
  - nota de las pantallas solo de francés: `Por ahora, solo en francés.`;
  - nota de Aprende: `Las lecciones y las frases, por ahora, solo en francés.`;
  - Aprende vacío: `` `Todavía no tienes palabras en ${name.toLowerCase()}.` `` y el botón `Ir a Palabras` (`#/vocabulario`);
  - sin voz: `` `Este dispositivo no tiene voz ${adjectiveFem}.` `` en el quiz y `` `No hay voz ${adjectiveFem} en este dispositivo.` `` en los avisos;
  - JSON más nuevo: `Este archivo es de una versión más nueva de la app. Actualízala y vuelve a intentarlo.`;
  - etiquetas del formulario: `` `${name} (con artículo si es sustantivo)` `` y `` `Ejemplo en ${name.toLowerCase()} (opcional)` ``;
  - dirección: `` `${name} → español` `` y `` `Español → ${name.toLowerCase()}` ``;
  - mazo: `` `Añadir ${deck.name}` ``.
- **Valores del italiano:** `code 'it'`, `name 'Italiano'`, `htmlLang 'it'`, `voiceLang 'it-IT'`, `adjectiveFem 'italiana'`, `deck null`. Solo cambia si se aprueba el mazo (Tarea 7).
- **Valores del francés:** `adjectiveFem 'francesa'`, `deck { url: 'data/a1-deck.json', name: '100 palabras A1' }`.
- **Caché:** `CACHE_VERSION` pasa de `'v34'` a `'v35'`, y los archivos nuevos se suman a `PRECACHE_URLS`.
- **Proceso:**
  - TDD en toda la lógica;
  - ninguna prueba se borra ni se debilita; una prueba cuyo requisito cambió se reescribe y se anota en el informe;
  - total de pruebas ≥ 1156;
  - `npm test` y `npm run lint` dan 0 fallos.
- **Código:**
  - todo texto se escribe con `textContent`, nunca con `innerHTML`;
  - comentarios breves en español, y nombres de variables y archivos en inglés.
- **Interfaz:**
  - para la etiqueta, el selector y las notas, se usan la skill frontend-design y `DESIGN.md`;
  - botones táctiles de 44 px o más, contraste de 4,5:1 o más y foco visible;
  - **cada pantalla nueva o cambiada se comprueba tocando desde Inicio a 360 px**, con la forma de volver visible y también solo con teclado.
- **Contenido:** ninguna palabra en italiano entra en la app sin la aprobación del usuario. Lo dudoso se marca con REVISAR.

## Foco de revisión

1. **Ida y vuelta de idioma** (Tarea 8): de francés a italiano, agregar 2 palabras y estudiarlas, y volver a francés.
   - Las palabras, las tarjetas, Progreso y las nuevas pendientes de francés quedan idénticas.
   - Italiano tiene su propio cupo de palabras nuevas por día.
2. **Italiano activo sin palabras** (Tareas 2 y 3): nunca queda un callejón sin salida.
   - Aprende muestra el mensaje de vacío con "Ir a Palabras".
   - La etiqueta "Italiano ›" se ve y lleva al selector.
3. **Teléfono sin voz italiana** (Tarea 2): `pickVoice` nunca elige una voz francesa (ni otra) para `it-IT`.
   - El dictado se desactiva con el texto italiano.
   - No aparece ningún botón de escuchar que lea con voz francesa.
4. **Importar un CSV o JSON francés con italiano activo** (Tarea 4): las palabras van a francés y la confirmación dice "a Francés", que ahora se ve porque hay más de un idioma en uso.
5. **Escribir a mano `#/leer`, `#/conversar`, `#/construir` o `#/construir/<id>` con italiano activo** (Tarea 5): se ve la nota compartida con el enlace de vuelta, nunca una pantalla rota ni datos de francés mezclados.

---

## Estructura de archivos

| Archivo | Qué hace |
|---|---|
| `js/lang/it.js` (nuevo) | Las reglas del italiano y el módulo `italian` |
| `js/lang/fr.js` | Suma `formFields`, `adjectiveFem` y `deck` |
| `js/lang/index.js` | `LANGUAGES = [french, italian]` |
| `js/lib/in-use.js` (nuevo) | `languagesInUse`, la regla de "idioma en uso" |
| `js/lib/speech.js` | `pickVoice(voices, voiceLang)`; `pickFrenchVoice` queda como atajo para las pantallas que son solo de francés |
| `js/lib/today.js` | `todayPlan` sin las estaciones de francés y con el estado vacío |
| `js/lib/stats.js` | `accuracy` filtra por idioma |
| `js/lib/transfer.js` | Aviso para un JSON de una versión más nueva |
| `js/lib/quiz.js` | El mensaje sin voz depende del idioma |
| `js/screens/voice.js` | `playWord` y `hasVoice` del idioma, en lugar de `playFrench` y `hasFrenchVoice` |
| `js/screens/french-only.js` (nuevo) | La nota compartida "Por ahora, solo en francés." |
| `js/screens/language-picker.js` (nuevo) | El selector en Ajustes y la etiqueta en Aprende |
| `index.html`, `css/styles.css` | El bloque del selector, la etiqueta, la sección de la nota y los botones de dirección `to-es`/`from-es` |
| Pantallas `vocabulary`, `study`, `quiz`, `learn`, `practice`, `progress` y `app.js` | Se adaptan al idioma activo |
| `docs/contenido/it-piloto.md` (nuevo) | El mazo piloto para revisar |

---

### Task 1: módulo italiano y contrato ampliado

**Archivos:**
- Crear: `js/lang/it.js` y `tests/lang-it.test.js`.
- Modificar: `js/lang/fr.js`, `js/lang/index.js`, `tests/lang-registry.test.js`, `tests/helpers/fake-language.js` (con las claves nuevas), `sw.js` (suma `js/lang/it.js` a `PRECACHE_URLS`) y `tests/precache.test.js`.

**Lo que produce:**
```
// Contrato, además de lo que ya tiene (ver js/lang/fr.js):
formFields: [{ key: 'gender', label: 'Género', kind: 'choice',
               options: [{ value: 'm', label: 'Masculino' }, { value: 'f', label: 'Femenino' }, { value: '', label: 'Sin género' }] }]
adjectiveFem: string
deck: { url: string, name: string } | null
// js/lang/it.js
export function normalizeItalianWord(value): string
export const italian: Language   // code 'it', name 'Italiano', htmlLang 'it', voiceLang 'it-IT', adjectiveFem 'italiana', deck null
// js/lang/index.js
LANGUAGES = [french, italian]
```

- **Reglas del italiano:** son las del §5.2 del diseño de la entrega 2.
  - Artículos masculinos: `il, lo, i, gli, un, uno`. Femeninos: `la, le, una, un'`. `l'` no indica el género.
  - Con género, la palabra debe llevar artículo, y el artículo debe coincidir con el género.
  - Los errores siguen el patrón de los franceses:
    - `"Con género, escribe el artículo: il, lo, l', i, gli, le, un, uno, una o un'."`;
    - `` `«${artículo}» es ${masculino|femenino}: cambia el género o el artículo.` ``.
  - `lemmaOf` quita el artículo solo si la palabra tiene género.
  - `duplicateKey` normaliza y pasa a minúsculas.
  - `sortKey` quita el artículo inicial.
  - Columnas del CSV: `italiano, espanol, ejemplo_italiano, ejemplo_espanol, genero`. El género se lee con el mismo `parse` que en francés.
- **`italian.checkAnswer(typed, expected, { requireAccents })`:**
  - primero normaliza cada final de palabra donde una vocal va seguida de apóstrofo (`e'`, `perche'`, `citta'`, `piu'`), **salvo** cuando `expected` tiene ese mismo apóstrofo (`po'`);
  - después compara con `checkAnswer` del núcleo;
  - un acento cambiado por apóstrofo da `{ correct: !requireAccents, accentOnly: true }`.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - **`tests/lang-it.test.js`:**
    - **Apóstrofos:** `normalizeItalianWord('l’ amico') === "l'amico"`, y lo mismo con ‘ y ʼ.
    - **Validación:**
      - `italian.validateFields('amico', { gender: 'm' }).term` es el texto de error del artículo;
      - `italian.validateFields('la libro', { gender: 'm' }).gender === '«la» es femenino: cambia el género o el artículo.'`;
      - no dan error `lo zaino`/m, `gli amici`/m, `un'amica`/f, `l'acqua`/f, `l'amico`/m ni `uno studente`/m.
    - **`lemmaOf`:** `italian.lemmaOf("L’acqua", { gender: 'f' }) === 'acqua'` y `italian.lemmaOf('un po\'', { gender: null }) === "un po'"`.
    - **`checkAnswer`, sin exigir acentos:**
      - `e'` contra `è` da `{ correct: true, accentOnly: true }`;
      - `perche'` contra `perché` da `accentOnly: true`;
      - `un po'` contra `un po'` da `{ correct: true, accentOnly: false }`;
      - `un pò` contra `un po'` da `{ correct: true, accentOnly: true }`;
      - `Città` contra `città` da correcto, sin aviso.
    - **`checkAnswer`, exigiendo acentos:** `e'` contra `è` da `{ correct: false, accentOnly: true }`.
    - **Caso límite:** `''` contra `è` da `{ correct: false, accentOnly: false }`.
    - **Orden:** `sortKey('lo zaino') === 'zaino'`.
  - **`tests/lang-registry.test.js`:**
    - el test del contrato cubre `formFields` (lista de objetos con `key`, `label` y `kind`), `adjectiveFem` (texto) y `deck` (`null` o un objeto con `url` y `name`), para `[...LANGUAGES, fake]`;
    - `getLanguage('it') === italian`;
    - cada `key` de `formFields` está en `fieldKeys`.
- [ ] **Paso 2:** ejecutar `node --test tests/lang-it.test.js tests/lang-registry.test.js`. Esperado: FAIL.
- [ ] **Paso 3:** implementar. `it.js` puede importar de `../lib/words.js` y `../lib/answer-check.js`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos.
- [ ] **Paso 5:** commit con el mensaje `feat: módulo de idioma italiano y contrato con campos, adjetivo y mazo`.

---

### Task 2: lógica común por idioma (idiomas en uso, voz, plan del día, aciertos, importación)

**Archivos:**
- Crear: `js/lib/in-use.js` y `tests/in-use.test.js`.
- Modificar: `js/lib/speech.js`, `js/lib/today.js`, `js/lib/stats.js`, `js/lib/transfer.js` y `js/lib/quiz.js`.
- Pruebas: `tests/speech.test.js`, `tests/today.test.js`, `tests/stats.test.js`, `tests/transfer.test.js` y `tests/quiz.test.js`.

**Lo que produce:**
```
// js/lib/in-use.js
export function languagesInUse({ words, study, active, codes }): string[]   // langsOf({ words, study }) ∪ {active}, en el orden de codes
// js/lib/speech.js
export function pickVoice(voices, voiceLang): { voice, exact } | null       // misma preferencia que hoy: región exacta y local, luego región exacta, luego mismo idioma
export function pickFrenchVoice(voices)                                     // = pickVoice(voices, 'fr-FR')
// js/lib/today.js
todayPlan({ hasWords, wordsDue, sentencesDue, lesson, lessonsReady, frenchExtras = true, languageName = 'Francés' })
// js/lib/stats.js
accuracy(history, today, days = ACCURACY_DAYS, lang = null)                 // con lang: solo las entradas donde langOfEntry(e) === lang
// js/lib/quiz.js
modeStatus(..., { voiceAdjective })                                         // el mensaje sin voz usa el adjetivo; si no se pasa, queda 'francesa'
```
- `langsOf` sale de `js/lib/backup.js` y `langOfEntry` de `js/lib/study-storage.js`. Se reutilizan, no se copian.
- **`todayPlan` con `frenchExtras: false`:**
  - no aparecen las estaciones Frases ni Lección;
  - `followUp` no menciona frases ni lecciones;
  - si `!hasWords`: `title = ` `` `Todavía no tienes palabras en ${languageName.toLowerCase()}.` `` y `action = { text: 'Ir a Palabras', href: '#/vocabulario' }`.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - **`languagesInUse`:**
    - solo palabras `fr` y activo `fr` da `['fr']`;
    - palabras `fr` y activo `it` da `['fr', 'it']`, aunque el italiano no tenga palabras (**foco 2**);
    - sin palabras `it`, pero con una tarjeta `it-es` o una entrada de historial `lang: 'it'`, incluye `'it'`;
    - el resultado sigue el orden de `codes`.
  - **`pickVoice`:**
    - `[fr-FR local, it-IT]` con `'it-IT'` elige `it-IT` con `exact: true`;
    - `[it_IT]` (con el formato de Android) también;
    - `[it-CH]` da `exact: false`;
    - `[fr-FR, en-US]` con `'it-IT'` da `null` (**foco 3**);
    - `pickFrenchVoice` da los mismos resultados que las pruebas actuales.
  - **`todayPlan` con `frenchExtras: false`:**
    - las estaciones son solo `['Palabras']`;
    - con `hasWords: false, languageName: 'Italiano'`, el título es exactamente `Todavía no tienes palabras en italiano.` y la acción `{ text: 'Ir a Palabras', href: '#/vocabulario' }`;
    - con `frenchExtras: true` (el valor por defecto), todas las pruebas actuales siguen iguales.
  - **`accuracy` con `lang: 'it'`:** ignora las respuestas del quiz sin `lang`, que cuentan como francés.
  - **`readImport`:**
    - un JSON con `version: 4` o `version: '3'` da `fatal` con el texto fijo del JSON más nuevo;
    - un CSV con `frances` e `italiano` va a `'fr'` e incluye las columnas italianas en `ignoredColumns` (pendiente de la entrega 1).
  - **Mensaje sin voz:** con `voiceAdjective: 'italiana'`, el dictado bloqueado dice `Este dispositivo no tiene voz italiana.`
- [ ] **Paso 2:** ejecutar las pruebas anteriores. Esperado: FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos, con la prueba de frontera en verde.
- [ ] **Paso 5:** commit con el mensaje `feat: idiomas en uso, voz por idioma y plan del día sin lecciones para otros idiomas`.

---

### Task 3: selector de idioma y etiqueta en Aprende

**Archivos:**
- Crear: `js/screens/language-picker.js`.
- Modificar: `index.html` (bloque en Ajustes y etiqueta junto al `h1` de Aprende), `css/styles.css` y `js/app.js`.
- Pruebas: `tests/index-html.test.js` y `tests/styles.test.js` si se fijan reglas.

**Consume:** `languagesInUse` (Tarea 2); `createLangPrefs` y `LANG_KEY` (de `js/lib/lang-prefs.js`); `LANGUAGES` y `getLanguage`.

**Lo que produce:**
```
initLanguagePicker({ root, languages, active, inUse, langPrefs, reload, notify })
// pinta el fieldset en Ajustes, muestra la etiqueta si inUse.length > 1 y conecta el enlace de la etiqueta
```

- [ ] **Paso 0:** cargar la skill frontend-design y leer `DESIGN.md` antes de decidir el aspecto.
- [ ] **Paso 1: escribir las pruebas que fallan** (`tests/index-html.test.js`):
  - dentro del bloque Ajustes de "Datos y copia" hay un `<fieldset>` con un `<legend>` `Idioma que estudias` y un contenedor vacío para las opciones (las opciones las pinta el JS desde `LANGUAGES`);
  - junto al `h1` de Aprende hay un enlace de la etiqueta `hidden` por defecto, con un elemento para el nombre;
  - hay una zona de avisos con `role="status"` para cuando no se puede guardar.
- [ ] **Paso 2:** ejecutar `node --test tests/index-html.test.js`. Esperado: FAIL.
- [ ] **Paso 3: implementar.**
  - **Opciones del selector:** un `input type="radio"` con su `<label>` por idioma, escritos con `textContent`, y el activo marcado.
  - **Al cambiar de idioma:**
    - `langPrefs.save(code)`;
    - si lanza un error, se muestra el aviso del almacenamiento (`messages.js`) y se vuelve a marcar el idioma anterior;
    - si funciona, `location.hash = '#/aprende'` y después `reload()`.
  - **Etiqueta:**
    - visible si `inUse.length > 1`, con texto `` `${name}` `` y un `›` con `aria-hidden="true"`;
    - nombre accesible `` `Idioma: ${name}. Cambiar idioma` ``;
    - al tocarla lleva a Progreso, abre el `<details>` "Datos y copia" y pone el foco en el radio del idioma activo.
  - **`app.js`:** calcula `inUse` con `languagesInUse({ words: wordStore.getWords(), study: studyStore.getState(), active: language.code, codes: languageRegistry.codes() })` y llama a `initLanguagePicker`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, `npm start` y, a 360 px:
  - desde Inicio, ir a Progreso → Datos y copia → Ajustes, elegir Italiano;
  - la app se recarga en Aprende y se ve "Italiano ›";
  - tocar la etiqueta lleva al selector con el foco puesto;
  - volver a Francés: la etiqueta desaparece si solo francés tiene datos;
  - hacer lo mismo solo con Tab y Enter.
- [ ] **Paso 5:** commit con el mensaje `feat: elegir el idioma que estudias en Ajustes y etiqueta del idioma en Aprende`.

---

### Task 4: Palabras, Estudiar y Quiz en el idioma activo

**Archivos:**
- Modificar: `js/screens/vocabulary.js`, `js/screens/study.js`, `js/screens/quiz.js`, `js/screens/voice.js` y `index.html` (botones de dirección con `value="to-es"`/`"from-es"`, ids `settings-direction-to-es`/`-from-es`; etiquetas de dirección vacías, que rellena el JS).
- Pruebas: `tests/index-html.test.js` (botones de dirección, reescritos al requisito nuevo) y las pruebas de lógica que toquen.

**Consume:** `formFields`, `adjectiveFem`, `deck`, `htmlLang`, `checkAnswer` y `voiceLang` (Tarea 1); `pickVoice` (Tarea 2); `languagesInUse` (Tarea 2).

**Lo que produce:**
```
// js/screens/voice.js
hasVoice(synth, language): Promise<boolean>
playWord({ synth, text, rate, notice, language, showAccent, onFail })   // reemplaza a playFrench (actualizar a todos quienes lo llamaban)
```

- **Palabras:**
  - las etiquetas del formulario usan los textos fijos;
  - los campos de `formFields` se pintan donde hoy está el grupo de género, manteniendo `name="gender"` y los ids de hoy;
  - el filtro de género aparece solo si el idioma tiene un campo `gender`;
  - los `lang` de las entradas y de la lista son `language.htmlLang`;
  - el botón del mazo se ve solo si `language.deck`, con el texto `` `Añadir ${deck.name}` ``;
  - el aviso "Se añadirán N palabras a ‹Nombre›" aparece si `inUse.length > 1` (en lugar de `codes().length > 1`).
- **Estudiar:**
  - los textos de dirección son los fijos;
  - los botones `to-es`/`from-es` se pasan directo a `saveSettings`, sin el mapa de los radios;
  - `lang` del anverso: `language.htmlLang`.
- **Quiz:**
  - revisa con `language.checkAnswer`;
  - `lang` del idioma;
  - `voiceAdjective: language.adjectiveFem`;
  - el dictado y el botón de escuchar usan `playWord` y `hasVoice` con `language`.
- **Pantallas que siguen solo en francés** (`build.js`, `reader.js`): mantienen `pickFrenchVoice`.

- [ ] **Paso 1: escribir o reescribir las pruebas que fallan.**
  - en `index-html.test.js`, los botones de dirección pasan a `to-es`/`from-es` (requisito nuevo; anotarlo en el informe);
  - hay un contenedor para los campos propios del idioma;
  - el texto de las etiquetas de dirección está vacío en el HTML.
- [ ] **Paso 2:** ejecutar `node --test tests/index-html.test.js`. Esperado: FAIL.
- [ ] **Paso 3:** implementar. Con francés activo, cada texto queda **idéntico** al de hoy: «Francés (con artículo si es sustantivo)», «Ejemplo en francés (opcional)», «Francés → español» y «Añadir 100 palabras A1».
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, a 360 px con italiano activo:
  - añadir `l'amico`/m y `la casa`/f;
  - intentar `la libro`/m, que debe dar el error de género;
  - estudiar las dos palabras;
  - hacer un quiz escrito respondiendo `e'` contra `è` si alguna palabra lo tiene, o comprobar el aviso de acento con una palabra propia como `caffè`;
  - con francés activo, todo se ve igual que antes;
  - importar un CSV francés con italiano activo y comprobar que la confirmación dice "a Francés" (**foco 4**).
- [ ] **Paso 5:** commit con el mensaje `feat: Palabras, Estudiar y Quiz en el idioma activo`.

---

### Task 5: Aprende, Practica y las pantallas que son solo de francés

**Archivos:**
- Crear: `js/screens/french-only.js` y `tests/french-only.test.js`.
- Modificar: `js/screens/learn.js`, `js/screens/practice.js`, `js/app.js` (guarda en el cambio de ruta) e `index.html` (sección `screen-french-only` con `h1` y nota).

**Lo que produce:**
```
// js/screens/french-only.js
export const FRENCH_ONLY_SCREENS = ['build', 'reader', 'chat']
export function frenchOnlyRoute(screenId, langCode): boolean   // pura: true si la pantalla es solo de francés y langCode !== 'fr'
export function renderFrenchOnly(section, { title, backHref, backLabel })   // textContent; nota 'Por ahora, solo en francés.'
```
- **`app.js`:** si `frenchOnlyRoute(screen.id, language.code)` es `true`, muestra `screen-french-only` en lugar de la pantalla.
  - El título es el de la pantalla pedida.
  - El enlace de vuelta es su padre (`#/aprende` o `#/practica`).
  - Cubre `#/construir`, `#/construir/<id>`, el repaso de frases, `#/leer` y `#/conversar`.
- **Aprende con otro idioma activo:**
  - `todayPlan({ ..., frenchExtras: false, languageName: language.name })`;
  - debajo, la nota de Aprende;
  - sin enlaces a lecciones.
- **Practica con otro idioma activo:** las fichas Leer y Conversar dejan de ser enlaces (`<a>` cambia a un elemento sin `href`, o `aria-disabled` sin navegación) y muestran `Por ahora, solo en francés.` en su línea de detalle.

- [ ] **Paso 1: escribir las pruebas que fallan.**
  - `frenchOnlyRoute('reader', 'it') === true`;
  - `frenchOnlyRoute('reader', 'fr') === false`;
  - `frenchOnlyRoute('study', 'it') === false`;
  - `FRENCH_ONLY_SCREENS` contiene exactamente `['build', 'reader', 'chat']`;
  - en `index-html.test.js` existe `screen-french-only` con un `h1` con `tabindex="-1"`, la nota y el enlace de vuelta.
- [ ] **Paso 2:** ejecutar las pruebas. Esperado: FAIL.
- [ ] **Paso 3:** implementar.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, a 360 px con italiano activo:
  - Aprende muestra la acción de italiano o el vacío con "Ir a Palabras";
  - en Practica, Leer y Conversar se ven desactivadas;
  - escribir `#/leer` muestra la nota con su enlace de vuelta (**foco 5**);
  - con francés activo, todo queda igual que hoy.
- [ ] **Paso 5:** commit con el mensaje `feat: Aprende y Practica en el idioma activo; nota para lo que es solo francés`.

---

### Task 6: Progreso por idioma

**Archivos:**
- Modificar: `js/screens/progress.js` e `index.html` si hace falta un contenedor por idioma.
- Pruebas: `tests/stats.test.js` si hace falta, más una función pura nueva si la pantalla arma secciones.

**Consume:** `languagesInUse`, `wordStates({ words, cards, algorithm, language })`, `accuracy(..., lang)` y `wordsOfLang`.

- Son comunes la racha, el objetivo del día y el gráfico de 14 días.
- **Por cada idioma en uso:** el estado de las palabras (nuevas, en aprendizaje, dominadas), la lista de palabras dominadas y los aciertos del quiz, con el nombre del idioma como subtítulo (`h3`).
- **Con un solo idioma en uso:** sin subtítulo, y el texto de la pantalla **idéntico** al de hoy (se comprueba con la comparación del texto de Progreso de la Tarea 8).
- Las palabras dominadas llevan el `lang` de su idioma.

- [ ] **Paso 1:** escribir la prueba que falla de una función pura nueva `progressSections({ inUse, words, cards, history, algorithm, today, languages })`, que devuelve `[{ code, title: name|null, states, rates }]`. Debe dar:
  - `title: null` cuando `inUse.length === 1`;
  - dos secciones con `['Francés', 'Italiano']` cuando hay dos idiomas;
  - los aciertos de italiano no incluyen respuestas del quiz sin `lang`.
- [ ] **Paso 2:** ejecutar la prueba. Esperado: FAIL.
- [ ] **Paso 3:** implementar `progressSections` en `js/lib/stats.js` y pintar las secciones en `progress.js`.
- [ ] **Paso 4:** ejecutar `npm test` y `npm run lint`. Esperado: 0 fallos. Después, a 360 px, Progreso con francés e italiano en uso muestra las dos secciones.
- [ ] **Paso 5:** commit con el mensaje `feat: Progreso con una sección por idioma en uso`.

---

### Task 7: mazo piloto de italiano (punto de detención)

**Archivos:**
- Crear: `docs/contenido/it-piloto.md`.
- Solo si el usuario lo aprueba: crear `data/it-deck.json`, y modificar `js/lang/it.js` (`deck`), `sw.js` (`PRECACHE_URLS`), `tests/lang-it.test.js` y la prueba del contenido del mazo (siguiendo `tests/a1-deck.test.js`).

- [ ] **Paso 1:** escribir `docs/contenido/it-piloto.md`.
  - **Formato:** sigue `docs/contenido/a1-deck.md`, con una tabla por palabra con: italiano con artículo, español, ejemplo en italiano, traducción, categoría y género.
  - **Contenido:**
    - unas 20 palabras A1 muy frecuentes: saludos, personas, casa, comida y verbos básicos;
    - al menos un caso de `lo`, `gli`, `l'` y `un'`, para probar las reglas;
    - frases cortas;
    - REVISAR en toda palabra, género o traducción dudosa.
- [ ] **Paso 2:** commit con el mensaje `docs: mazo piloto de italiano para revisar`.
- [ ] **Paso 3: DETENERSE.** El controlador pide al usuario que revise `docs/contenido/it-piloto.md` y espera su respuesta. No se sigue sin ella.
- [ ] **Paso 4: si lo aprueba.**
  - Primero, prueba que falla: `data/it-deck.json` es un vocabulario JSON v3 con `lang: 'it'`; cada palabra pasa `validateWord` con `italian`, no hay duplicadas, y hay tantas palabras como en el documento aprobado.
  - Después, generar el JSON desde el documento aprobado, poner `italian.deck = { url: 'data/it-deck.json', name: '20 palabras A1' }` (con el número real si no son 20) y sumarlo a `PRECACHE_URLS`.
  - Commit con el mensaje `feat: mazo inicial de italiano revisado`.
- [ ] **Paso 4 bis: si no lo aprueba.** Aplicar sus correcciones al documento y volver al paso 3. Si decide no tener mazo, `deck` queda `null` y se anota en el informe.

---

### Task 8: caché, README y verificación de punta a punta

**Archivos:**
- Modificar: `sw.js` (`CACHE_VERSION = 'v35'`, más los archivos nuevos de las Tareas 2, 3 y 5) y `tests/precache.test.js`.
- Modificar: `README.md`, con el selector de idioma, el italiano y cómo cambiar de idioma.

- [ ] **Paso 1:** sumar a `PRECACHE_URLS` cada archivo nuevo (`js/lib/in-use.js`, `js/screens/language-picker.js` y `js/screens/french-only.js`) y subir la versión. Ejecutar `npm test` y `npm run lint`: 0 fallos.
- [ ] **Paso 2:** commit con el mensaje `chore: caché v35 y README con el italiano`.
- [ ] **Paso 3 (controlador): recorrido en Chromium sin ventana a 360 px**, con el script de la entrega 1 adaptado.
  1. **En `main`:** datos de francés (mazo, 5 repasos, quiz), anotando el texto de Progreso.
  2. **Actualizar** con el aviso "Actualizar". Progreso queda idéntico, y no se ve la etiqueta.
  3. **Pasar a italiano** con el selector. Comprobar que:
     - aparecen la etiqueta y el vacío de Aprende;
     - se agregan 2 palabras y se estudian;
     - Practica muestra Leer y Conversar desactivadas;
     - `#/leer` muestra la nota.
  4. **Volver a francés.** Las palabras, las tarjetas, las nuevas pendientes y la sección de francés de Progreso quedan iguales que en el paso 2; Progreso muestra las dos secciones (**foco 1**).
  5. **Copia de seguridad:** hacer una copia y restaurarla. Restaurar una copia v6 vieja deja intacto el italiano.
  6. **Sin conexión:** recorrer todas las pantallas de la capa 1 en los dos idiomas. Debe haber 0 errores en la consola.
- [ ] **Paso 4:** releer el diff completo, pedir la revisión final y escribir el informe de cierre de 6 puntos.
