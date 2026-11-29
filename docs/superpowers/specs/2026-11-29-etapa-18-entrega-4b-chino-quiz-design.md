# Etapa 18, entrega 4b: el Quiz en chino

**Estado:** propuesta para aprobar (29/11/2026). Completa la entrega 4a (`docs/superpowers/specs/2026-11-29-etapa-18-entrega-4a-chino-lectura-design.md`) y sigue el §5.4 y el §5.5 del diseño principal (`docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md`).

## 1. Para qué

- La pareja del usuario estudia chino. Le importa sobre todo leer y pronunciar bien.
- La 4a dejó en el Quiz solo la opción múltiple (caracteres → significado). Esta entrega agrega:
  - escribir el **pinyin con tonos**;
  - un **dictado** de la palabra;
  - el aviso **«solo te falló el tono»**;
  - opción múltiple **también al revés** (significado → caracteres).
- **Éxito:**
  - escribir `ni3 hao3` o `nǐ hǎo` cuenta como correcto;
  - `ni hao` da «Correcto, pero ojo con el tono», o «Solo te falló el tono» si se exigen los tonos;
  - el dictado lee 你好 y se responde con su pinyin.

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- **Escribir:** ves el significado en español y escribes el pinyin de la palabra.
- **Dictado:**
  - oyes la palabra (`term`) y escribes su pinyin;
  - sirve para palabras sin frase de ejemplo;
  - necesita la voz china. Sin ella, se desactiva con «Este dispositivo no tiene voz china.».
- **Opción múltiple mezclada** (decisión del usuario):
  - en cada pregunta, al azar, se ven los caracteres y se elige el significado, o se ve el significado y se elige entre caracteres;
  - en la segunda forma, después de responder, cada opción muestra su pinyin.
- **Casilla «Exigir tonos»:** vuelve a verse, con su texto de ayuda (ya están en `zh.js`).
- **Dos arreglos que quedaron de la 4a:**
  - buscar con números de tono (`ni3`, `hao3`) encuentra la palabra;
  - `qv4`, `jv1`, `xv2` y `yv3` se guardan con `u` (`qù`, `jū`, `xú`, `yǔ`), como en los diccionarios: después de j, q, x e y, la ü se escribe u.

**No objetivos**
- Dictar caracteres: hay demasiadas palabras que suenan igual.
- Cambios de tono al hablar (`bù` → `bú`, tercer tono seguido): se pide el tono escrito.
- Dictar o escribir la frase de ejemplo en chino.
- Validar el pinyin contra una tabla de sílabas.

**Anti-objetivos**
- Que cambie algo del Quiz de francés, italiano o alemán: modos, textos, respuestas esperadas, historial.
- Que se pierda o mezcle el historial de respuestas.

## 3. Enfoques

1. **El idioma declara qué espera el Quiz (elegido).** Ganchos opcionales en el contrato (sección 4). El Quiz los usa y, si un idioma no los declara, se comporta como hoy. Es el patrón de la 4a.
2. **Casos especiales de chino en `quiz.js`.** Más corto hoy, pero rompe la regla de que el núcleo no sabe de idiomas.
3. **Un modo aparte para «elegir caracteres».** Descartado por el usuario: prefirió la opción múltiple mezclada.

## 4. Diseño

### 4.1 Contrato del idioma (todo opcional; sin el dato, el comportamiento de hoy)

| Gancho | Por omisión (fr, it, de) | Chino |
|---|---|---|
| `quizExpected(word, mode)`: lo que se compara en «write» y «dictation» | write → `term`; dictation → `exampleTerm` | los dos → `fields.pinyin` |
| `dictationText(word)`: lo que lee la voz en el dictado | `exampleTerm` | `term` |
| `dictationNeedsExample` | `true` | `false` |
| `choiceDirections` | `['to-es']` | `['to-es', 'from-es']`, mezcladas al azar |
| `quizModes` | los tres | los tres (se quita la limitación de la 4a) |
| `quizTexts` (textos propios del Quiz, se combinan con los comunes) | — | ver 4.3 |
| `normalizeQuery(text)`: limpia lo que se busca en Palabras | sin cambio | convierte números a tonos (`ni3` → `nǐ`) |

### 4.2 `checkAnswer` del chino (`js/lang/zh.js`)

1. **Se normalizan los dos lados:**
   - se convierten los números a tonos (`toToneMarks`);
   - se pasa a NFC y minúsculas;
   - `v` y `u:` pasan a `ü`;
   - se quitan espacios, apóstrofos, guiones y puntuación.
2. **Si son iguales:** es correcto, sin aviso.
3. **Si son iguales sin tonos** (`stripTones`): es un error solo de tono.
   - El resultado es `{ correct: !requireAccents, accentOnly: true, formHint: 'accent' }`.
   - Con `formHints: { accent: 'el tono' }`, el título dice «Correcto, pero ojo con el tono» o «Solo te falló el tono».
4. **Si no:** es incorrecto.
5. **Vacío:** es incorrecto, como hoy.
6. **`lu` y `lü` son sílabas distintas:** escribir `lu4` por `lǜ` es incorrecto.

### 4.3 Pantalla del Quiz con chino

**Textos de los modos:**
- opción múltiple: «Ves caracteres o un significado y eliges la respuesta.»;
- escribir: el botón dice «Escribir el pinyin»; la descripción, «Ves el significado y escribes el pinyin con tonos.»;
- dictado: «Oyes una palabra en chino y escribes su pinyin.».

**Campo de respuesta:**
- etiqueta «Escribe el pinyin (puedes usar números: ni3 hao3)»;
- `lang="zh-Latn-pinyin"` y sin mayúscula automática.

**Tras responder:**
- la «Respuesta correcta» muestra el pinyin;
- la línea de lectura de la 4a («你好 · nǐ hǎo») aparece en todos los modos.

**Opción múltiple al revés:**
- la pregunta muestra el significado;
- las opciones muestran caracteres, con `lang="zh-Hans"`, en un tamaño legible;
- después de responder, cada opción agrega su pinyin debajo, en un `span` con `textContent` y `lang="zh-Latn-pinyin"`.

**Historial:** se guarda igual que hoy (`mode: 'choice'`, `correct`, `accentOnly`). La dirección no se guarda: las cifras de Progreso no cambian de significado.

**Casilla:** se ve «Exigir tonos», con su ayuda. Es **el mismo ajuste** que «Exigir acentos» (`settings.requireAccents`), que el diseño principal (§5.2) dejó común a todos los idiomas: solo cambia la etiqueta. No hay cambio en lo que se guarda.

**Audio en la opción múltiple al revés** *(mi decisión)*:
- antes de responder, el botón de escuchar de la pregunta se oculta, porque si no delataría la respuesta;
- después de responder, aparece el botón de escuchar de la respuesta y lee los caracteres.

**«Respuesta correcta» según el modo** *(mi decisión)*:
- opción múltiple, caracteres → significado: el significado (como hoy);
- opción múltiple al revés: los caracteres;
- escribir y dictado: el pinyin.

En todos los modos sigue debajo la línea «你好 · nǐ hǎo».

**Bloque de ejemplo tras responder** *(mi decisión)*: en chino muestra la frase de ejemplo y su traducción si existen, también en el dictado, porque la palabra ya está en la línea de lectura.

**Opciones al revés** *(mi decisión)*: las distractoras tampoco repiten los mismos caracteres. Así, 行 xíng y 行 háng no salen juntas.

**Resumen al final del Quiz** *(mi decisión)*:
- cada pregunta fallada muestra «你好 · nǐ hǎo — hola», es decir, caracteres, pinyin y significado, sea cual sea el modo o la dirección;
- con francés, italiano y alemán queda como hoy.

### 4.4 Arreglos de la 4a

- **`toToneMarks`:** después de `j`, `q`, `x` e `y`, la `ü` se escribe `u` (`qv4` → `qù`, `xue2` sigue `xué`). Después de `l` y `n` se mantiene (`lv4` → `lǜ`).
- **`filterWords`:** aplica `language.normalizeQuery` si existe, antes de `searchKey`. Así `ni3 hao3`, `ni3` y `hao3` encuentran 你好.
- **Alcance de la regla de la ü** *(mi decisión)*:
  - vale para todo lo que pasa por `toToneMarks`: guardar, importar y responder;
  - las palabras ya guardadas no se migran (en la práctica, las del mazo HSK 1 no la usan);
  - al responder, una `ü` escrita tras j, q, x o y (`jü4`) también se acepta;
  - `nue4` no equivale a `nüè`: hay que escribir `nve4` o `nü`.

## 4.5 Límites aceptados del dictado *(mi decisión)*

- **La voz lee los caracteres tal como suenan.** Por ejemplo, 你好 suena «ní hǎo» por el cambio de tercer tono.
  - Si se escribe lo que se oyó (`ni2 hao3`), sale el aviso «Solo te falló el tono», y la respuesta correcta muestra el tono escrito (`nǐ hǎo`).
  - Es coherente con la regla de pedir el tono escrito.
- **Caracteres con más de una lectura** (行): la voz puede leer otra lectura. Se acepta. El mazo HSK 1 no tiene palabras así.

## 5. Restricciones

- Las del proyecto (CLAUDE.md):
  - TDD; nunca se debilitan pruebas;
  - `textContent`;
  - accesible y sin conexión;
  - commits pequeños en español.
- La prueba de frontera sigue en verde: ningún archivo de `js/lib` importa `js/lang`.
- `CACHE_VERSION` pasa a `v39`.
- Con francés, italiano o alemán, los textos del Quiz quedan idénticos. Lo fijan pruebas con las cadenas exactas.

## 6. Lo que se deja al constructor

- Los nombres exactos de los ganchos (si mejoran los de la tabla).
- Cómo se reparten las tareas.
- El aspecto de las opciones con caracteres y del pinyin bajo cada opción, siguiendo `DESIGN.md`.

## 7. Decisiones

**Las tomó el usuario:**
- la opción múltiple en las dos direcciones, mezclada al azar;
- el resto ya estaba en el diseño principal: escribir el pinyin, el dictado de la palabra, el aviso de tono y el tono escrito (no el hablado).

**Las propuse yo** (revísalas):
- quitar los espacios al comparar (`nihao` = `ni hao`);
- `v` y `u:` valen como `ü` al responder;
- la línea «你好 · nǐ hǎo» en todos los modos;
- no guardar la dirección de la opción múltiple en el historial;
- los textos de los modos y del campo de respuesta;
- los dos arreglos de la 4a (búsqueda con números y la `ü` después de j, q, x, y);
- tras el chequeo del constructor:
  - la casilla es el mismo ajuste común;
  - el audio en la opción al revés;
  - la «Respuesta correcta» según el modo;
  - el resumen final;
  - las distractoras sin caracteres repetidos;
  - el alcance de la regla de la ü;
  - los límites del dictado.
