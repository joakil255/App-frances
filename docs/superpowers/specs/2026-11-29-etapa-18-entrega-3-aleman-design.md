# Etapa 18, entrega 3: alemán

**Estado:** propuesta para aprobar (29/11/2026). Parte del diseño principal `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md` (§5.2, §5.4, §5.5 y §5.8), que ya está aprobado. Aquí está solo lo que el alemán agrega, o lo que el diseño principal dejaba abierto.

## 1. Para qué

- El usuario estudia alemán en su teléfono, junto al francés, uno por temporada.
- **Su nivel:** sabe algo de alemán. Lo estudia por gusto.
- **El éxito:** elegir Alemán en el selector y repasar como en francés. Las palabras llevan su artículo, su género y su plural, y la app corrige lo que en alemán importa de verdad: mayúsculas, diéresis y ß.

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- un módulo `js/lang/de.js` con las reglas del §5.4 del diseño principal, registrado en `LANGUAGES`;
- el género **neutro** (`das`) y un campo de texto para el **plural**;
- el aviso «solo te falló la mayúscula» en el Quiz;
- la voz `de-DE`;
- un mazo piloto que el usuario revisa antes de que entre en la app.

**No objetivos**
- No hay lecciones, Construir frases, Leer ni Conversar en alemán: se ven con la nota «Por ahora, solo en francés.», igual que en italiano.
- El plural no es un ejercicio aparte: solo se muestra.
- No hay declinación, verbos separables ni conjugación.
- No se toca el servidor.

**Anti-objetivos** (sería un fracaso aunque funcione)
- que cambie algo del francés o del italiano: textos, datos o el comportamiento del Quiz;
- que se pierda o se mezcle progreso entre idiomas;
- que entre contenido en alemán sin la revisión del usuario.

## 3. Enfoques

1. **Módulo de idioma más tres extensiones pequeñas del contrato (elegido).** `de.js` declara sus reglas. El núcleo aprende tres cosas genéricas: un campo de texto en el formulario, opciones de género que vienen del idioma y un tipo de aviso de forma, que puede ser de acento o de mayúscula. Respeta la frontera: el núcleo no sabe de idiomas.
2. **Casos especiales de alemán en las pantallas** (`if (lang === 'de')`). Es más rápido hoy, pero rompe la prueba de frontera y obliga a repetir el trabajo con el chino.
3. **Guardar el plural como una palabra aparte.** Duplica tarjetas y progreso, y el diseño principal ya decidió que el plural va dentro de `fields`.

Recomiendo el 1, igual que en la entrega 2.

## 4. Reglas del alemán (`js/lang/de.js`)

Identidad:
- `code: 'de'`, `name: 'Alemán'`, `htmlLang: 'de'`, `voiceLang: 'de-DE'`, `adjectiveFem: 'alemana'`;
- collator `Intl.Collator('de', { sensitivity: 'base' })`.

**Campos (`fields`)**
- `gender`: `'m'`, `'f'`, `'n'` o `null`.
- `plural`: texto, o `null` si va vacío.

**Términos**
- Se guardan tal como se escriben, tras la normalización común: NFC, recortar y juntar espacios. **Se respetan las mayúsculas.**
- **Artículo y género:**
  - `der` es masculino, `die` femenino y `das` neutro;
  - con género, la palabra debe empezar por uno de los tres, y el artículo debe coincidir con el género;
  - sin género, el artículo puede ir o no. Así entran sustantivos que solo existen en plural, como `die Eltern`.
- **Mayúscula del sustantivo (mi propuesta):** con género, la palabra que sigue al artículo debe empezar con mayúscula. Si no, aparece el error «En alemán los sustantivos van con mayúscula: der Hund.».
- **Plural (mi propuesta):**
  - si no va vacío, debe empezar por `die` y seguir con mayúscula (`die Häuser`). Si no, aparece el error «El plural lleva «die» y mayúscula: die Häuser.»;
  - vacío significa sin plural, o que no se anotó.
- **Duplicadas:** se comparan con el artículo incluido y respetando las mayúsculas (`der See` y `die See` son palabras distintas, igual que `die Weise` y `weise`). Solo se comparan palabras alemanas entre sí.
- **`lemmaOf`:** con género, quita el artículo (`der Hund` → `Hund`), sin pasar a minúsculas.
- **`sortKey`:** sin el artículo, con el collator alemán.
- **Búsqueda (`searchTexts`):**
  - entrega el plural más las formas transcritas de la palabra y del plural: `ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`;
  - así `hauser`, `haeuser` y `Häuser` encuentran la misma palabra, y `strasse` encuentra `Straße`;
  - el núcleo ya ignora mayúsculas y quita diacríticos al buscar.

**Respuestas (`checkAnswer`, Quiz «Escribir» y «Dictado»)**
- Se ignoran los espacios sobrantes y la puntuación, igual que hoy.
- `ae/oe/ue/ss` escritos en lugar de `ä/ö/ü/ß` cuentan como **correctos sin aviso**: es una forma aceptada de escribir alemán.
- Escribir `a` en vez de `ä`, o `s` en vez de `ß`, es un **error de diéresis o ß**. Se tolera o se exige con la casilla, igual que los acentos en francés.
- Si solo difieren las mayúsculas, es un **error de mayúscula**. Se tolera o se exige con la misma casilla.
  - **Mi propuesta:** la mayúscula del artículo inicial no cuenta, porque el teclado del teléfono suele ponerla sola. Así `Der Hund` es correcto para `der Hund`, pero `der hund` da el aviso. En un verbo sí cuenta: `Essen` por `essen` da el aviso.
- Si fallan la mayúscula y la diéresis a la vez, aparece el aviso de diéresis.

## 5. Cambios genéricos en el núcleo y las pantallas

Todo esto sale del módulo del idioma. **Con francés o italiano, los textos quedan idénticos a hoy**, y lo comprueban pruebas que comparan las cadenas exactas.

1. **Opciones de género por idioma.** El filtro «Género» de Palabras, los botones del formulario y el texto del detalle («Neutro») usan las opciones de `formFields`.
   - En francés e italiano siguen exactamente igual: Todos, Masculino, Femenino, Sin género.
   - En alemán se agrega Neutro.
2. **Campo de texto en el formulario** (`kind: 'text'`), usado por el plural:
   - etiqueta «Plural (opcional)», con `lang="de"`, sin mayúscula automática;
   - se muestra en el detalle de la palabra, en el reverso de la tarjeta de Estudiar y en la ficha;
   - todo con `textContent`.
3. **Tipo de aviso de forma.** `checkAnswer` sigue devolviendo `{ correct, accentOnly }` y agrega `formHint`: `'accent'` o `'case'`.
   - El idioma da el nombre de cada aviso: en francés e italiano, «el acento»; en alemán, «la diéresis o la ß» y «la mayúscula».
   - Los títulos quedan «Correcto, pero ojo con …» y «Solo te falló …», que en francés dan exactamente los mismos textos de hoy.
   - En el historial, `accentOnly` sigue en `true` para los dos tipos de aviso, así las cifras de Progreso no cambian de significado.
4. **Etiqueta de la casilla.** El idioma da el texto:
   - francés e italiano: «Exigir acentos», igual que hoy;
   - alemán: «Exigir diéresis, ß y mayúsculas».
5. **CSV del alemán:** columnas `aleman, espanol, ejemplo_aleman, ejemplo_espanol, categoria, genero, plural, revisar`.
   - `genero` acepta `m`, `f`, `n`, `masculino`, `femenino`, `neutro` o vacío.
   - El francés y el italiano no cambian.

## 6. Voz

- La voz se elige con `pickVoice(voices, 'de-DE')`, que ya existe.
- Sin voz alemana, se comporta igual que con el italiano: el dictado se desactiva con «Este dispositivo no tiene voz alemana.», y el botón de escuchar avisa al tocarlo. El usuario aprobó dejarlo así en la entrega 2.
- **No verificado:** si tu teléfono tiene instalada la voz `de-DE`. Lo compruebas tú en el teléfono al cerrar la entrega.

## 7. Mazo piloto

- **Archivo:** `docs/contenido/de-piloto.md`, con unas 20 palabras.
- **Nivel (mi propuesta):** como ya sabes algo, mezcla A1 frecuente con algunas A2.
- **Contenido:**
  - las mismas cinco categorías que el italiano: Saludos, Personas, Casa, Comida y Verbos;
  - cada sustantivo con artículo, género y plural;
  - al menos un caso de `der`, `die` y `das`, uno con diéresis y uno con `ß`;
  - frases de ejemplo naturales y cortas, con traducción al español de Chile.
- REVISAR en todo lo dudoso.
- **No entra en la app hasta que lo apruebes.** Después pasa a `data/de-deck.json`, con el botón «Añadir 20 palabras A1-A2» (o el número real).

## 8. Restricciones

- Las mismas reglas del proyecto (CLAUDE.md):
  - TDD, y nunca se borran ni se debilitan pruebas;
  - `textContent` para todo texto que escriba el usuario o venga de un archivo;
  - pantalla para teléfono primero, accesible y sin conexión;
  - commits pequeños en español.
- La prueba de frontera sigue en verde: `js/lib` no importa `js/lang`, salvo `lookup.js`.
- `CACHE_VERSION` sube a `v36` y los archivos nuevos van a `PRECACHE_URLS`.

## 9. Lo que se deja al constructor

- Los nombres exactos de las claves nuevas del contrato (`formHint`, el nombre de cada aviso, la etiqueta de la casilla) y cómo se reparten las tareas.
- El aspecto del campo de plural, que sigue `DESIGN.md` y los campos que ya existen.

## 10. Decisiones

**Las tomó el usuario:**
- alemán para él;
- sabe algo de alemán y lo estudia por gusto;
- el botón de escuchar sin voz queda como en italiano.

**Las propuse yo** (revísalas):
- la mayúscula obligatoria del sustantivo al guardar;
- el plural con `die` obligatorio;
- `ae/oe/ue/ss` aceptados sin aviso;
- la mayúscula del artículo inicial no cuenta al responder;
- el aviso de diéresis gana si fallan las dos cosas;
- «Exigir diéresis, ß y mayúsculas» como etiqueta;
- el mazo A1 con algunas A2.
