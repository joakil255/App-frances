# Etapa 18 (opcional) — Soporte multilingüe: italiano, alemán y chino mandarín (capa 1)

Fecha: 28/11/2026 · Rama de diseño: `etapa-18-multilingue-diseno`

## 1. Para qué

La app sirve hoy solo para francés. La van a usar **dos personas, cada una en su propio teléfono**, para estudio personal:

- **El usuario:** francés (como hasta ahora) y **alemán**, en el mismo teléfono.
- **Su pareja:** **chino mandarín continental** (caracteres simplificados, pinyin, voz `zh-CN`). Su prioridad es **leer los caracteres y pronunciarlos bien**, no escribirlos a mano.
- **Italiano:** nadie lo estudia por ahora, pero el usuario decidió **implementarlo igual**. Sirve además como prueba de que el modelo admite un idioma nuevo, por ser el más parecido al francés.

Esta etapa entrega la **capa 1** para los tres idiomas y deja el código separado en un **núcleo** (repaso, almacenamiento, PWA, importar) y **módulos por idioma**. Así siguen siendo posibles las tres arquitecturas evaluadas (sección 4).

### Las tres capas de la app

| Capa | Qué incluye | En esta etapa |
|---|---|---|
| 1. Núcleo | Palabras, importar y exportar, Estudiar (repaso), Quiz, Progreso, escuchar con la voz del sistema | **Sí, para it, de y zh** |
| 2. Lecciones | Aprende y Construir frases | No: etapa futura, una por idioma |
| 3. Funciones con Claude | Conversar (con micrófono), consultar una palabra, historias (Leer), corrección de frases | No: etapa futura, una por idioma |

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- Un modelo de datos que admita fr, it, de y zh desde el principio: campo de idioma, campos comunes y **campos flexibles por idioma**.
- Una migración que conserve intactos el francés actual y su progreso, con pruebas.
- Un módulo por idioma con sus reglas de texto (normalizar, duplicadas, buscar, ordenar, revisar respuestas) y sus pruebas, incluidos los casos límite.
- Un selector de idioma recordado en cada teléfono. Palabras, Estudiar y Quiz trabajan con el idioma activo. Progreso muestra todos los idiomas que tengan palabras.
- Ejercicios propios del chino: elegir entre opciones en las dos direcciones, escribir pinyin con tonos y dictado en pinyin.
- Un mazo piloto de unas 20 palabras por idioma, **solo como documento de revisión**. Entra en la app solo cuando el usuario lo aprueba (el chino lo revisa su pareja).

**No objetivos**
- Capas 2 y 3 en it, de y zh. No cambian ni el comportamiento del servidor ni sus instrucciones. La única excepción es una línea: `server/src/lookup-normalize.js` importa hoy `lemmaOf` de `js/lib/words.js` y pasará a importarlo de `js/lang/fr.js`. La función es la misma, así que no hace falta volver a publicar el servidor: el que está publicado ya lleva su propia copia. Las pruebas del servidor se ejecutan igual.
- Perfiles de usuario. Cada persona usa su propio teléfono.
- Compartir progreso entre las dos personas.
- Escribir caracteres chinos, ya sea en papel, con trazos en pantalla o con el teclado chino del teléfono.
- Corregir la pronunciación o los tonos con el micrófono.
- Chino tradicional, zhuyin o cantonés.
- Medidores (量词) u otros campos que no se pidieron.

**Anti-objetivos** (sería un fracaso aunque funcione)
- Perder o alterar una sola palabra, tarjeta, historial, historia o frase del francés, en el teléfono o en una copia de seguridad antigua.
- Que una PWA ya instalada abra una pantalla rota tras actualizar.
- Que aparezca contenido en it, de o zh que el usuario (o su pareja, para el chino) no haya revisado.
- Dependencias nuevas o fuentes pesadas. No se incluye una fuente china: se usa la del sistema.
- Que la app quede peor para francés, ya sea más lenta, más confusa o con más pasos.

## 3. Restricciones

- Las de `CLAUDE.md`:
  - sin backend para la capa 1 y datos en `localStorage`;
  - `textContent`, nunca `innerHTML`;
  - TDD para toda la lógica, incluidos los casos límite de vacío, acentos, datos grandes y sin conexión;
  - no se borra ni se debilita ninguna prueba para que pase;
  - interfaz en español;
  - mobile-first y accesible, usando la skill frontend-design y `DESIGN.md` para todo componente nuevo (el selector de idioma y los campos por idioma).
- Sin dependencias nuevas. La conversión de pinyin y sus tablas se escriben a mano, como datos y funciones puras.
- **Service worker:** sumar los archivos nuevos a `PRECACHE_URLS` y subir `CACHE_VERSION` (hoy `v33`) en cada entrega que cambie archivos de la app.
- **El atributo `lang` va en cada texto del idioma estudiado** (`fr`, `it`, `de`, `zh-Hans`), para que el lector de pantalla y la elección de fuente funcionen.
- **Las claves del navegador mantienen su nombre** (`app-frances`, `app-frances-study`, …).
- Todo francés, italiano, alemán o chino que se escriba va marcado con REVISAR si hay duda.

## 4. Enfoques considerados (arquitectura)

**Dato que pesa en las tres opciones:** todas las apps de `joakil255.github.io` comparten origen, así que el navegador les da el mismo `localStorage`. Dos apps separadas tendrían que usar nombres de clave distintos para no pisarse los datos.

| | (a) Una sola app modular | (b) Dos apps independientes (latinas y chino) | (c) Núcleo compartido y dos apps |
|---|---|---|---|
| Mantenimiento | **Bajo:** cada arreglo se hace una vez, en una sola publicación | **Alto:** cada arreglo (accesibilidad, repaso, caché) se hace dos veces y las copias se separan con el tiempo | **Medio:** el núcleo se arregla una vez, pero hay dos manifiestos, dos service workers y dos revisiones antes de publicar |
| Qué se duplica | Nada | Todo: núcleo, pantallas, PWA | Pantallas, manifiesto, service worker, íconos |
| Cómo se comparte el progreso | Cada teléfono guarda todos sus idiomas en un solo lugar: una copia de seguridad y una pantalla de Progreso con todos | Separado por app, con claves distintas por app | Igual que (b) |
| A favor | Lo más simple y lo más parecido a lo que ya existe | El chino puede tener una interfaz libre | El chino puede tener pantallas propias sin copiar el núcleo |

**Elegido: (a)**, por decisión del usuario. Ellos no comparten teléfono, la pareja elige "chino" una vez y la capa 1 no necesita pantallas distintas. (c) quedaría para después, si las capas 2 o 3 del chino pidieran pantallas muy distintas.

**Cómo (b) y (c) siguen siendo posibles:** con la separación núcleo y módulos de la sección 5.1 y la prueba que la vigila. Pasar a (c) sería mover carpetas y crear un segundo `index.html`, manifiesto y service worker, sin reescribir la lógica.

## 5. Diseño

### 5.1 Organización del código

- **`js/lib/` es el núcleo:**
  - archivos: `scheduler`, `queue`, `storage`, `study-storage`, `backup`, `csv`, `transfer`, `stats`, `dates`, `router`, `speech` y las partes genéricas de `words` y `answer-check`;
  - no conoce ningún idioma: recibe el módulo del idioma como parámetro;
  - **los módulos de capa 3** (`chat`, `lookup`, `story`, `sentence*`, `texts`) y los de capa 2 (`lessons`, `build-*`) siguen siendo solo francés en esta etapa. No hace falta moverlos, pero pueden importar `js/lang/fr.js` si necesitan reglas francesas.
- **`js/lang/`**: `fr.js`, `it.js`, `de.js`, `zh.js` e `index.js`, que es el registro con la lista de idiomas y cómo obtener el módulo por código.
- **El contrato de cada módulo** (los nombres exactos quedan para el plan):
  - `code` (`'de'`), `name` (`'Alemán'`), `htmlLang` (`'de'`, `'zh-Hans'`), `voiceLang` (`'de-DE'`, `'zh-CN'`);
  - `fields`: los campos propios, con etiqueta, tipo y si son obligatorios;
  - `normalizeTerm`, `lemmaOf`, `duplicateKey`, `searchKeys` y `sortKey` (con su `Intl.Collator`);
  - `validateFields`, `checkAnswer` y `quizModes`;
  - las columnas propias del CSV.
- **Las reglas francesas** que hoy están en `words.js` y `answer-check.js` se mudan a `js/lang/fr.js` **sin cambiar su comportamiento**. Las pruebas actuales siguen pasando, apuntando a la nueva ubicación si hace falta.
- **Prueba de frontera:** ningún archivo del núcleo importa de `js/lang/` ni de `js/screens/`. Ningún módulo de idioma importa de `js/screens/`. Las excepciones de capa 2 y 3 indicadas arriba van listadas en la prueba.

### 5.2 Modelo de datos

**Palabra (esquema 3)**
```
{ id, lang: 'fr'|'it'|'de'|'zh',
  term, meaning, exampleTerm, exampleMeaning,   // antes fr, es, exampleFr, exampleEs
  category, needsReview, lemma,
  fields: { … propios del idioma … },
  createdAt, updatedAt }
```

| Idioma | `fields` | Notas |
|---|---|---|
| fr | `gender`: `'m'`, `'f'` o `null` | Igual que hoy, solo cambia de lugar |
| it | `gender`: `'m'`, `'f'` o `null` | El artículo va dentro de `term`, como en francés |
| de | `gender`: `'m'`, `'f'`, `'n'` o `null`; `plural`: texto, puede ir vacío (`'die Häuser'`) | Singular con artículo en `term` |
| zh | `pinyin` (obligatorio, con marcas de tono); `examplePinyin` (obligatorio si hay ejemplo) | `term` = caracteres simplificados; sin género |

- Regla invariable, igual que hoy: `lemma === módulo.lemmaOf(term, fields)`. Siempre se recalcula y nunca se confía en lo que trae un archivo.
- **Las duplicadas se comparan dentro de cada idioma:** la misma palabra puede estar en francés y en italiano a la vez.

**Tarjetas de repaso**
- El `id` sigue siendo `idPalabra:dirección`. La dirección es `fr-es` / `es-fr` (como hoy), `it-es`, `de-es`, `zh-es` o su inversa.
- **Las tarjetas francesas no cambian.**

> **Nota 29/11/2026 (R4, sustituye al esquema 2 de este apartado):** el documento de estudio que se guarda **sigue en `schemaVersion` 1**, sin copia v1. `direction` se guarda como `'fr-es'` (= "del idioma al español") o `'es-fr'` (= "del español al idioma"); los valores genéricos solo existen en memoria. Motivo: una pestaña con la versión anterior de la app vería un valor nuevo como dato dañado y reiniciaría todo el progreso de estudio. Las entregas 2 a 4 no deben terminar esta migración.

**Ajustes del estudio (esquema 2)** _(reemplazado por la nota anterior)_
- `direction` pasa de `fr-es` / `es-fr` a un valor genérico: "del idioma al español" o "del español al idioma". La migración convierte `fr-es` y `es-fr`.
- **Mi propuesta:**
  - `direction`, `algorithm` y `requireAccents` son comunes a todos los idiomas;
  - `newPerDay` se cuenta **por idioma** (10 nuevas de alemán y 10 de francés, no 10 en total);
  - `requireAccents` pasa a significar "exigir la forma exacta", que cubre acentos, diéresis, tonos y mayúsculas en alemán. Su etiqueta en pantalla cambia según el idioma.

**Historial**
- Las entradas nuevas llevan `lang`.
- Las antiguas, sin `lang`, se tratan como `fr`.
- Las entradas existentes no se reescriben.

**Idioma activo**
- Se guarda en una clave aparte de preferencias del teléfono (`app-frances-lang`). Queda fuera de la copia de seguridad, igual que los ajustes de voz.
- Sin valor guardado, el idioma activo es `fr`. Así el teléfono del usuario sigue igual.
- **Mi propuesta para la primera vez:** en un teléfono nuevo y vacío, la app pregunta qué idioma estudiar antes de cargar nada. Así la pareja no ve francés.

### 5.3 Migración y compatibilidad

1. **Palabras, de la versión 2 a la 3:**
   - antes se guarda una copia intacta de la v2 en una clave aparte, como ya se hizo de la v1 a la v2;
   - después se renombran los campos y `gender` entra en `fields`;
   - si falla el guardado, la app sigue con los datos migrados solo en memoria y avisa, igual que hoy.
2. **Ajustes del estudio, de la versión 1 a la 2:** con la misma regla de copia previa. _(Reemplazado por la nota 29/11/2026 de §5.2: el esquema se queda en 1 y no hay migración.)_
3. **Copia de seguridad, versión 7:** incluye todos los idiomas.
   - se siguen leyendo las versiones 1 a 6: sus palabras se toman como francés y se convierten;
   - una app vieja que reciba una v7 muestra el aviso que ya existe: "La copia es de una versión más nueva de la app".
   - **Restaurar reemplaza solo los idiomas que trae la copia** (decisión del usuario):
     - una copia v1 a v6 trae solo francés: reemplaza las palabras, tarjetas e historial de francés y **no toca** los demás idiomas;
     - una v7 reemplaza los idiomas que contiene;
     - un idioma que está en el teléfono pero no en la copia se conserva entero: palabras, tarjetas (por el `wordId` de sus palabras) e historial (por su `lang`; sin `lang` = francés);
     - las historias y las frases (capa 2 y 3, solo francés) se restauran como hoy;
     - los ajustes comunes se toman de la copia, como hoy;
     - `restoreWarning` nombra los idiomas que se reemplazan y los que no se tocan ("Se reemplazarán tus palabras y tu progreso de Francés. Alemán no se toca.");
     - se mantiene la regla actual de no dejar datos a medias: si una escritura falla, todas las claves vuelven a como estaban.
4. **Vocabulario JSON, versión 3:** lleva `lang`. Los archivos v1 y v2 (`fr`/`es`) se siguen aceptando como francés.
5. **CSV:**
   - las columnas comunes se llaman `palabra, significado, ejemplo, ejemplo_significado, categoria, revisar`, más las propias de cada idioma (`genero`, `plural`, `pinyin`, `ejemplo_pinyin`);
   - se siguen aceptando las columnas antiguas `frances`, `espanol`, `ejemplo_frances` y `ejemplo_espanol` como francés;
   - exportar exporta el idioma activo.
   - **A qué idioma va una importación (mi decisión):**
     - si el archivo declara su idioma (vocabulario JSON v3 con `lang`), va a **ese** idioma;
     - si es un archivo antiguo sin idioma (JSON v1/v2, `data/a1-deck.json`, CSV con `frances`/`espanol`), va a **francés**;
     - solo un CSV con las columnas genéricas va al idioma activo;
     - en los tres casos, la pantalla de confirmación dice **a qué idioma** van las palabras antes de guardar ("Se añadirán 12 palabras a Francés"), y nada se reetiqueta en silencio.
6. **Pruebas obligatorias:**
   - un almacenamiento v2 real (el mazo A1 más tarjetas e historial) migra sin perder nada: mismos `id`, mismos textos y las mismas tarjetas encontradas por la cola y por Progreso;
   - una copia v6 restaura el francés igual que antes;
   - con francés y alemán en el teléfono, restaurar una copia v6 deja intactos las palabras, las tarjetas y el historial de alemán;
   - con francés y alemán en el teléfono, restaurar una v7 que solo trae alemán deja intacto el francés;
   - un CSV antiguo importa igual que antes;
   - un fallo de guardado a mitad de la migración no deja datos a medias.

**Lo que rompería datos si se hace mal** (cada punto lleva prueba):
- renombrar `fr`/`es` sin convertir los archivos y las copias antiguas;
- cambiar el `id` de las tarjetas, porque se perdería todo el progreso de repaso;
- olvidar `es-fr` en la conversión de `direction`;
- calcular duplicadas entre idiomas distintos, porque rechazaría palabras válidas;
- meter un archivo en un idioma que no le corresponde (ver las reglas de importación);
- restaurar una copia que borre un idioma que la copia no trae.

### 5.4 Reglas de texto por idioma

Lo común a todos (núcleo): NFC, recortar, juntar espacios y quitar la puntuación al revisar respuestas, como hoy.

**Francés:** sin cambios.

**Italiano**
- **Apóstrofos:** los curvos (’ ‘ ʼ) pasan a recto y se quitan los espacios a su lado (`l’ amico` queda `l'amico`).
- **Artículos y género:**
  - masculinos: `il, lo, i, gli, un, uno`;
  - femeninos: `la, le, una, un'`;
  - `l'` no indica el género;
  - si la palabra tiene género, debe llevar artículo, y el artículo debe coincidir con el género.
- **Respuestas:**
  - los acentos se toleran o se exigen, igual que en francés;
  - `e'` o `perche'` (apóstrofo usado como acento) cuentan como "error solo de acento" frente a `è` o `perché`;
  - **excepción con prueba:** `po'` es la forma correcta y `pò` está mal.
- **Orden y búsqueda:** `Intl.Collator('it')`, sin el artículo inicial.

**Alemán**
- **Mayúsculas:** cuentan, porque los sustantivos llevan mayúscula.
  - escribir `haus` en vez de `Haus` da el aviso "solo mayúscula";
  - si se exige la forma exacta, es un error.
- **Diéresis y ß:**
  - `ae, oe, ue, ss` se aceptan como forma correcta de escribir `ä, ö, ü, ß`;
  - escribir `a` en vez de `ä`, o `s` en vez de `ß`, cuenta como "error solo de acento".
- **Artículos y género:**
  - `der` es masculino, `die` femenino y `das` neutro, en el singular de `term`;
  - si la palabra tiene género, debe llevar artículo, y el artículo debe coincidir con el género.
- **Duplicadas:** se comparan con el artículo incluido y con mayúsculas. `der See` (el lago) y `die See` (el mar) son palabras distintas, igual que `die Weise` y `weise`.
- **Búsqueda:**
  - no distingue mayúsculas ni diéresis: `hauser` encuentra `Häuser`, y `strasse` encuentra `Straße`;
  - busca también en el plural.
- **Orden:** `Intl.Collator('de')`, sin el artículo.

**Chino**
- **Caracteres (`term`, `exampleTerm`):**
  - se quitan todos los espacios;
  - la puntuación ancha (，。？！：；「」) se trata como puntuación;
  - `term` debe contener al menos un carácter chino (`\p{Script=Han}`).
- **Pinyin:**
  - se guarda con marcas de tono y en minúsculas (`nǐ hǎo`);
  - al escribir se aceptan también números de tono (`ni3 hao3`, `lv4` y `lu:4` dan `lǜ`; el 5 o la ausencia de número es el tono neutro). La marca va en la vocal correcta según la regla estándar (a/e, luego `ou`, luego la última vocal);
  - al comparar no importan los espacios, el apóstrofo (`xi'an`) ni las mayúsculas;
  - si solo fallan los tonos, la respuesta es "error solo de tono", y se tolera o se exige igual que los acentos;
  - **se exigen los tonos escritos, no los que cambian al hablar:** `nǐ hǎo` y no `ní hǎo`;
  - la validación es ligera (letras, marcas de tono, números del 1 al 5 y espacios). **No** se valida contra una tabla de sílabas en esta etapa.
- **Duplicadas:** caracteres más pinyin con tonos, porque `行` puede ser `xíng` o `háng`.
- **Búsqueda:** por caracteres, por pinyin sin tonos (`nihao` encuentra `nǐ hǎo`) o por español.
- **Orden:** por pinyin sin tonos y, en caso de empate, por tono. No depende de la colación china del navegador, que no está verificada en Android.

### 5.5 Ejercicios por idioma

| Ejercicio | fr | it | de | zh |
|---|---|---|---|---|
| Elegir entre opciones | ✓ | ✓ | ✓ | ✓, en las dos direcciones: carácter → significado y significado → carácter. Cada opción de carácter muestra también su pinyin **después** de responder |
| Escribir | ✓ | ✓ | ✓ | **Escribir el pinyin con tonos** a partir del significado. Es el ejercicio principal |
| Dictado | ✓ | ✓ | ✓ | **Escuchar la palabra (`term`) y escribir su `pinyin`.** Funciona con palabras sin ejemplo. No se dictan caracteres, porque hay demasiadas palabras que suenan igual (`shì`: 是, 事, 市…) |
| Escuchar en Estudiar | ✓ | ✓ | ✓ | ✓ En la dirección chino → español, **el anverso muestra solo los caracteres**, para practicar la lectura. El reverso muestra el pinyin y el significado, con un botón para escuchar. En español → chino, el anverso es el significado |

- Las palabras alemanas sin `plural` funcionan igual. El plural se muestra en la tarjeta, pero no es un ejercicio aparte.
- **Sin voz del idioma en el teléfono:** el dictado se desactiva con el aviso del idioma ("Este dispositivo no tiene voz alemana") y el botón de escuchar no aparece. Ese es el comportamiento actual, ahora por idioma.
- **Elección de voz:** `pickVoice(voices, voiceLang)` generaliza `pickFrenchVoice`. Prefiere la local con región exacta, después la de región exacta y después cualquier voz del idioma, y devuelve `exact` igual que hoy. Para `zh-CN`: `zh-CN`, luego `zh` y luego `cmn`. **Nunca** elige `zh-HK` ni `yue`, que son cantonés.

### 5.6 Interfaz

- **Selector de idioma:**
  - visible cuando hay más de un idioma con datos, y en los ajustes;
  - cambiar de idioma no borra nada;
  - el diseño visual se decide con la skill frontend-design y `DESIGN.md`, con botones táctiles de al menos 44 px y etiqueta accesible.
- **Formularios de Palabras:**
  - los campos propios del idioma se dibujan a partir de `module.fields`;
  - las etiquetas comunes dicen el idioma: "Palabra en alemán", "Caracteres", "Significado en español".
- **Pantallas de capa 2 y 3** (Aprende, Construir, Leer, Conversar):
  - **mi propuesta:** con un idioma distinto del francés activo, sus entradas se ven con la nota "Por ahora, solo en francés" y no llevan a una pantalla rota;
  - con el francés activo, todo sigue igual que hoy;
  - **la acción del día (mi decisión):** con otro idioma activo, `todayPlan` solo considera las palabras de ese idioma. Las estaciones de Frases y Lección, con sus cifras en francés, no aparecen.
- **Progreso (mi decisión):**
  - **común a todos los idiomas:** la racha, el objetivo del día y el gráfico de 14 días, porque es una persona con un solo hábito de estudio;
  - **por idioma:** el estado de las palabras, las palabras dominadas y los aciertos, en una sección por idioma con palabras;
  - el historial antiguo sin `lang` cuenta como francés.
- **Chino:**
  - los caracteres se muestran con la fuente del sistema y `lang="zh-Hans"`;
  - el pinyin, en el tamaño de texto normal;
  - no se incluye ninguna fuente china (pesan varios MB).

### 5.7 Contenido

- **Por cada idioma** se escribe `docs/contenido/<lang>-piloto.md` con unas 20 palabras A1 frecuentes:
  - término, significado, ejemplo, traducción del ejemplo y los campos propios;
  - REVISAR en todo lo dudoso.
- **Ese contenido no entra en la app** hasta que el usuario lo apruebe. El chino lo revisa su pareja.
- **Después de la aprobación**, se convierte a `data/<lang>-deck.json` y se ofrece con el mismo botón de "Cargar el mazo" que existe para francés.
- Mientras tanto, cada idioma empieza vacío: se llena a mano o importando un CSV.

### 5.8 Entregas (orden de implementación)

Cada entrega tiene su rama desde `main` actualizado, su PR y su informe de cierre.

| # | Rama | Contenido | Estimación |
|---|---|---|---|
| 1 | `etapa-18-nucleo-idiomas` | Contrato de módulo, `fr.js` con las reglas actuales, esquema 3 y migraciones, copia v7 con restauración por idioma, CSV con columnas genéricas, prueba de frontera, idioma activo (sin selector visible si solo hay francés). **Sin cambios visibles para francés** | unas 3 sesiones de trabajo. Es la entrega más delicada, porque toca los datos que ya tienes |
| 2 | `etapa-18-italiano` | `it.js`, selector de idioma, formularios por idioma, Progreso por idioma, voz `it-IT`, mazo piloto para revisar | 1 sesión, más la revisión del mazo |
| 3 | `etapa-18-aleman` | `de.js` (mayúsculas, diéresis, ß, `der/die/das`, plural), voz `de-DE`, mazo piloto | 1 a 1,5 sesiones, más la revisión |
| 4 | `etapa-18-chino` | `zh.js` (pinyin con números a marcas, tonos, sin espacios), ejercicios propios, voz `zh-CN`, pregunta del primer uso, mazo piloto | 2 a 3 sesiones, más la revisión de la pareja |

> **Nota 29/11/2026 (pendiente para la entrega 2):** la entrega 1 dejó fijo para francés lo siguiente, y la entrega 2 debe conectarlo al idioma activo:
> - el quiz usa `checkAnswer` del núcleo en vez de `language.checkAnswer`;
> - los atributos `lang="fr"` en screens/index.html;
> - las etiquetas "Francés" de la dirección y los mapas de los radios en study.js (y los mapas de codificación guardada en study-storage.js);
> - `playFrench`, `speakFrench`, `pickFrenchVoice` y el texto "noVoice";
> - un mensaje fatal claro para un vocabulario JSON con `version > 3`;
> - una prueba de un CSV que traiga las columnas propias de dos idiomas.

- **Una sesión es una conversación de trabajo de unas 2 a 3 horas**, con plan, pruebas, revisión e informe. Son estimaciones gruesas, no verificadas.
- **El tiempo de revisión del contenido es de ustedes:** media hora a una hora por mazo.
- Cada entrega termina con la prueba en el teléfono real, abriendo la pantalla desde Inicio a 360 px.

## 6. Voz: verificado y no verificado

**Verificado en documentación oficial**
- **Síntesis en Android:** la lista oficial de idiomas de Google Text-to-Speech incluye "Italian (Italy)", "German (Germany)", "Chinese (China)", "Chinese (Taiwan)" y "Cantonese (Hong Kong)", con la advertencia "Some devices may not support all languages in all regions" ([Google](https://support.google.com/accessibility/android/answer/11101402?hl=en)).
- **Reconocimiento:** la especificación no fija idiomas: lo decide el navegador, que puede responder `language-not-supported`. Cada resultado trae solo `transcript` y `confidence`, sin fonemas, pronunciación ni tonos ([W3C](https://webaudio.github.io/web-speech-api/)). **Por eso Chrome no detecta errores de tono en chino:** a lo sumo reconoce otro carácter, o corrige en silencio.
- **Dónde se procesa el audio:** el navegador decide si va a un servidor (sin conexión no funciona) o al propio dispositivo. En el dispositivo hace falta descargar un paquete por idioma ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API)).
- **Modo local de Chrome:** solo Windows, Mac y Linux, con paquetes de unos 60 MB por idioma; Android no aparece ([Chromium](https://groups.google.com/a/chromium.org/g/blink-dev/c/VNOok2dbmHM/m/cz7ZnL59AAAJ)). La etapa 9 ya había comprobado que Android no lo tiene y que el modo local existe desde Chrome 139.

**No verificado**
- Que "Chinese (China)" sea mandarín. Es lo esperable, pero la página no lo dice.
- La lista exacta de idiomas que reconoce Chrome, en servidor y en local. No hay lista oficial.
- Qué voces trae Chrome de computador en cada sistema operativo. Se comprueba en los equipos reales.
- Si los teléfonos de ustedes tienen instaladas las voces `de-DE` y `zh-CN`. Se comprueba en la entrega 3 y en la 4.
- La colación china de `Intl.Collator` en Chrome Android. El diseño no depende de ella.
- La calidad de los tonos de la voz `zh-CN`, sobre todo en palabras sueltas.
- **Corregir tonos al hablar** requeriría un servicio externo de evaluación de pronunciación (la etapa 9 evaluó Azure para francés). No se verificó que corrija tonos en chino, y queda fuera porque enviaría datos fuera sin permiso.

## 7. Lo que se deja al constructor

- Los nombres exactos de funciones, archivos de prueba y claves del contrato.
- Cómo se reparten las tareas dentro de cada entrega.
- El diseño visual del selector y de los campos nuevos, con frontend-design y `DESIGN.md`.
- Los textos de los avisos, siguiendo el tono de `messages.js`.

## 8. Decisiones tomadas

**Las tomó el usuario**
- dos personas, cada una en su teléfono, sin perfiles;
- se implementa el italiano;
- en esta etapa, solo la capa 1;
- chino continental;
- en chino, la prioridad es leer y pronunciar;
- arquitectura (a);
- restaurar una copia reemplaza solo los idiomas que trae;
- el modelo de datos (`term`, `meaning`, `fields`), las tarjetas con el mismo `id`, las claves que mantienen su nombre y el selector con el idioma recordado en cada teléfono. Los aprobó con "Está bien así".

**Las propuse yo y el usuario no las ha objetado** (las marco para que pueda revisarlas):
- las reglas de texto de cada idioma (5.4) y los ejercicios de chino (5.5): dictado de la palabra en pinyin, y en chino → español solo los caracteres en el anverso;
- a qué idioma va cada importación (5.3);
- qué muestran Progreso y la acción del día con otro idioma activo (5.6);
- el cambio de una línea de importación en el servidor, sin volver a publicarlo;
- `newPerDay` por idioma y "exigir la forma exacta" común a todos;
- la pregunta de idioma en el primer uso de un teléfono vacío;
- las entradas de capa 2 y 3 visibles con la nota "Por ahora, solo en francés";
- el orden por pinyin sin la colación del navegador y la validación ligera del pinyin;
- el mazo piloto de unas 20 palabras y las estimaciones de tiempo.
