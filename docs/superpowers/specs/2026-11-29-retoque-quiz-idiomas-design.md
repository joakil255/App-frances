# Retoque del quiz en idiomas — diseño (aprobado)

## Intención
Que el quiz ayude más, sobre todo en chino, sin regalar respuestas.

## Qué se hace
1. **Pinyin en la pregunta.** Solo en opción múltiple, de caracteres a español: bajo los caracteres, `word.fields.pinyin` con `lang="zh-Latn-pinyin"`. Nunca en la pregunta del dictado, de escribir el pinyin ni de español a caracteres.
2. **Ajuste «Mostrar pinyin en la pregunta».** En el inicio del Quiz, bajo «Exigir tonos», solo en idiomas con lectura (hoy, chino) y con palabras. Dos opciones excluyentes: «Siempre» (por defecto) y «Después de responder». Con la segunda, la tarjeta empieza sin pinyin y al responder aparece bajo los caracteres. La línea «你好 · nǐ hǎo» del resultado no cambia.
3. **Pinyin del ejemplo.** En el resultado, `fields.examplePinyin` bajo la frase de ejemplo.
4. **Orden de botones.** «No lo sé» a la izquierda y «Comprobar» a la derecha, cambiando el HTML (no `order` de CSS), en móvil y escritorio. Intro en el campo sigue comprobando; Tab: campo → «No lo sé» → «Comprobar».
5. **Audio del ejemplo.** Altavoz en el bloque de ejemplo (`data-listen-example`) que lee exactamente el texto visible en `#quiz-example-fr` (en el dictado sin lectura, la palabra). Usa `playWord` y la voz del idioma (corta el audio anterior), se oculta sin voz y su etiqueta es «Oír el ejemplo en <idioma>». Francés, italiano, alemán y chino.

## No objetivos
Nada más. Sin dependencias. No cambian los datos de estudio ni el formato de la copia de seguridad. Las mejoras (a), (b) y (c) solo se proponen en el informe.

## Enfoques
- **Ajuste en clave propia de `localStorage` (elegido):** `js/lib/quiz-prefs.js`, como `reader-prefs.js`. No entra en la copia: es «de este teléfono». Si no se puede guardar, vale mientras la app siga abierta, sin aviso.
- **Junto a «Exigir tonos»:** entraría en la copia, pero obliga a cambiar la validación y el formato guardado. Descartado.
- Botones y audio: una sola forma sensata (reordenar el HTML; reutilizar `playWord`).

## Además
Pruebas actualizadas y nuevas, precarga del service worker, caché v39 → v40, README y DESIGN.md.
