# Etapa 18, entrega 4a: chino para leer y pronunciar

**Estado:** propuesta para aprobar (29/11/2026). Parte del diseño principal `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md` (§5.2, §5.4, §5.5, §5.6 y §5.8). Aquí está lo que el chino agrega, lo que el diseño principal dejaba abierto y lo que cambia al partir la entrega 4 en dos.

## 1. Para qué

- **Quién:** la pareja del usuario estudia chino mandarín en su propio teléfono: continental, caracteres simplificados, pinyin y voz `zh-CN`.
- **Su nivel:** sabe un poco, igual que el usuario.
- **Lo que más le importa:** **leer y pronunciar bien.**
- **Qué se considera éxito:**
  - abre la app por primera vez, elige Chino y no ve nada en francés;
  - carga un mazo o agrega palabras con su pinyin, escribiéndolo con números si quiere (`ni3 hao3` → `nǐ hǎo`);
  - repasa leyendo los caracteres y escuchando la voz china.

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos (entrega 4a)**
- **`js/lang/zh.js`** con las reglas del §5.4 del diseño principal: caracteres, pinyin con tonos, búsqueda, orden y duplicadas.
- **Palabras:**
  - los campos son «Caracteres», «Pinyin», «Significado en español», un ejemplo y el pinyin del ejemplo;
  - el pinyin se ve bajo los caracteres.
- **Estudiar:** en la dirección chino → español, el anverso muestra solo los caracteres; el reverso muestra el pinyin grande, el significado y el botón para escuchar.
- **Voz `zh-CN`:** nunca elige una voz cantonesa.
- **Pregunta del primer uso:** aparece en un teléfono que nunca abrió la app.
- **Quiz:** en chino queda solo «Elegir entre opciones», y el pinyin aparece después de responder.
- **Mazo piloto:** palabras de HSK 1, que se revisa antes de que entre en la app.

**No objetivos (quedan para la entrega 4b)**
- Escribir el pinyin en el Quiz, el dictado y el aviso «solo te falló el tono».
- Elegir los caracteres a partir del significado.
- Lecciones, Construir frases, Leer y Conversar en chino: igual que en italiano y alemán, muestran «Por ahora, solo en francés.».
- Fuentes chinas: se usa la del sistema.
- Validar el pinyin contra una tabla de sílabas.

**Anti-objetivos** (sería un fracaso aunque funcione)
- que cambie algo del francés, el italiano o el alemán;
- que el teléfono del usuario, que ya tiene datos, vea la pregunta del primer uso;
- que la voz lea el chino con una voz cantonesa;
- que entre contenido en chino sin revisión.

## 3. Enfoques

1. **Un módulo de idioma más extensiones genéricas del contrato (elegido).** `zh.js` declara sus reglas, y el núcleo y las pantallas aprenden piezas genéricas que el módulo activa:
   - la «lectura», es decir, el pinyin;
   - las etiquetas propias del formulario;
   - qué modos del Quiz existen;
   - las voces que se evitan.

   Es el mismo camino de italiano y alemán, y respeta la frontera núcleo/idiomas.
2. **Pantallas especiales para el chino.** Rompe la frontera y obliga a mantenerlas aparte.
3. **Esperar a tener todo el Quiz del chino.** Retrasa lo que más importa (leer y pronunciar) por lo secundario. El usuario aprobó partir la entrega en 4a y 4b.

## 4. Reglas del chino (`js/lang/zh.js`)

**Identidad**
- `code: 'zh'`, `name: 'Chino'`, `htmlLang: 'zh-Hans'`, `voiceLang: 'zh-CN'` y `adjectiveFem: 'china'` (así el aviso dice «Este dispositivo no tiene voz china.»).
- **Collator:** `Intl.Collator('es', { sensitivity: 'base', numeric: true })`. Solo ordena las claves de pinyin (más abajo) y las categorías en español, así que no depende de la colación china del navegador.
- **`fieldKeys`:** `['pinyin', 'examplePinyin']`. No hay género.
- El pinyin se marca con `lang="zh-Latn-pinyin"`.

**Caracteres** (`term` y `exampleTerm`)
- Se normalizan a NFC y se quitan **todos** los espacios.
- `term` debe tener al menos un carácter chino (`\p{Script=Han}`). Si no, el error es «Escribe la palabra en caracteres chinos.».
- La puntuación ancha (，。？！：；「」) se conserva en el ejemplo.

**Pinyin** (`pinyin` y `examplePinyin`)
- **Se escribe con marcas o con números.** `ni3 hao3` → `nǐ hǎo`. `lv4`, `lu:4` y `lü4` dan `lǜ`. El `5`, o no poner número, es el tono neutro: `ma5` → `ma`.
- **Dónde va la marca:** en la `a` o la `e` si hay; si no, en la `o` de `ou`; si no, en la última vocal.
- **Cuándo se convierte:** al guardar, también al importar.
- **Cómo se guarda:**
  - con marcas de tono, en NFC y con los espacios juntos;
  - el `pinyin` de la palabra en minúsculas;
  - el `examplePinyin` conserva mayúsculas y puntuación, porque es una frase.
- **Obligatorio:**
  - `pinyin` siempre. Si falta: «Escribe el pinyin con tonos, por ejemplo nǐ hǎo o ni3 hao3.»;
  - `examplePinyin` si hay ejemplo. Si falta: «Escribe el pinyin del ejemplo.».
- **Validación ligera** (no se compara con una tabla de sílabas): solo letras latinas, vocales con tono, `ü`, números del 1 al 5, espacios, apóstrofo y guion. En `examplePinyin` también se permite la puntuación común. Si no, el error es «El pinyin solo lleva letras, tonos (ā á ǎ à o 1 a 5) y espacios.».
- **Largo:** el mismo límite de 200 caracteres que los demás campos.

**Duplicadas, búsqueda y orden**
- **Duplicadas:** caracteres más pinyin con tonos (`行 xíng` y `行 háng` son distintas). Solo se comparan palabras chinas entre sí.
- **`lemmaOf`:** los caracteres.
- **Búsqueda (`searchTexts`):** el pinyin, y el pinyin sin espacios ni apóstrofos. Como el núcleo ya quita los diacríticos, `nihao`, `ni hao` y `nǐ hǎo` encuentran 你好. También busca por caracteres y por español.
- **Orden:** por pinyin sin tonos y, si hay empate, por los tonos (1, 2, 3, 4 y después el neutro). Esto pide un cambio pequeño en el núcleo: `sortKey(term, fields)` recibe también los campos. Francés, italiano y alemán ignoran el segundo dato.

**CSV**
- **Columnas:** `chino, espanol, ejemplo_chino, ejemplo_espanol, categoria, pinyin, ejemplo_pinyin, revisar`.
  - Es el mismo orden en que hoy se exporta cualquier idioma: los textos comunes, la categoría, los campos propios y `revisar`.
  - Al importar, el orden da igual, porque las columnas se leen por su nombre. *(Mi decisión, para no tocar el exportador.)*
- **Obligatorias:** `chino` y `espanol` como columnas. El pinyin vacío da el error de la fila.
- La conversión de números a marcas también se aplica al importar.

## 5. Cambios genéricos (núcleo y pantallas)

0. **Contrato del idioma** *(mi decisión)*. Se puede ampliar, con pruebas que muestren que francés, italiano y alemán no cambian:
   - `validateFields(term, fields, { exampleTerm })` recibe el ejemplo, para exigir `examplePinyin` cuando hay ejemplo;
   - un gancho opcional `normalizeExample(text)` limpia `exampleTerm`. Sin él, se usa la limpieza común de hoy. El chino lo usa para quitar todos los espacios;
   - el error propio de `term` («Escribe la palabra en caracteres chinos.») sale de `validateFields`, igual que en alemán.

Todo sale del módulo. **Con francés, italiano o alemán, todo queda idéntico a hoy**, y lo fijan pruebas que comparan los textos exactos.

1. **Lectura** (`language.reading = { term: 'pinyin', example: 'examplePinyin' }`, opcional):
   - **En Palabras:** la fila de la lista muestra el pinyin junto a los caracteres. La ficha lo muestra bajo los caracteres y bajo el ejemplo.
   - **En Estudiar:** el reverso lo muestra grande bajo los caracteres, y el ejemplo lleva su pinyin. El anverso de chino → español muestra **solo** los caracteres.
   - **En el Quiz «Elegir»:** el pinyin aparece en la respuesta, después de elegir.
   - Los campos de lectura no se muestran como «Pinyin: …» en las líneas extra del alemán.
2. **Etiquetas propias del formulario y del buscador** (opcionales, por idioma):
   - `termLabel: 'Caracteres'`;
   - `formFields`: `{ key: 'pinyin', label: 'Pinyin', kind: 'text', hint: 'Puedes escribir números: ni3 hao3.' }` y `{ key: 'examplePinyin', label: 'Pinyin del ejemplo', kind: 'text' }`;
   - `searchLabel: 'Buscar por caracteres, pinyin o español'`.

   Los campos de pinyin llevan `lang="zh-Latn-pinyin"`, sin mayúscula automática. El pinyin del ejemplo va **junto al ejemplo**, no antes de la categoría.
3. **Modos del Quiz por idioma** (`quizModes: ['choice']`, opcional; sin el dato, se usan los tres de siempre):
   - los modos que el idioma no tiene se ven desactivados, con el motivo «Llega pronto en chino.»;
   - la casilla de acentos se oculta si el idioma no tiene ni «Escribir» ni «Dictado».
4. **Voces que se evitan** (`voiceAvoid: ['zh-HK', 'zh-MO', 'yue']`, opcional):
   - `pickVoice` nunca elige una voz cuyo idioma empiece con uno de esos códigos;
   - **orden de preferencia para `zh-CN`:** `zh-CN` local, luego `zh-CN`, y después `cmn-CN` o `cmn-Hans-CN`, que se toman como voz exacta;
   - **última opción:** cualquier `zh` o `cmn` que no esté en la lista, por ejemplo `zh-TW`, marcada como voz no exacta.
5. **Pregunta del primer uso:**
   - **Cuándo:** solo si el teléfono **nunca** abrió la app, es decir, si no existen ni `app-frances` ni `app-frances-lang`.
   - **Qué hace:** muestra una pantalla «¿Qué idioma estudias?» con un botón de opción por idioma y el botón «Empezar». La nota dice «Puedes cambiarlo después en Progreso › Datos y copia.».
   - Si se elige otro idioma que el francés, **no se guardan las 60 palabras francesas iniciales**.
   - Al empezar, se guarda el idioma y se abre Aprende.
   - **Con datos en el teléfono:** no aparece nunca. El teléfono del usuario sigue igual.
   - **Si la pareja ya abrió la app antes:** tampoco aparece; usa el selector de Ajustes, como hoy.
   - **Diseño:** el aspecto lo decide la skill frontend-design, siguiendo `DESIGN.md`, con botones de al menos 44 px, foco visible y etiquetas.

## 6. Mazo piloto

- **Archivo:** `docs/contenido/zh-piloto.md`, con unas 20 palabras muy frecuentes de **HSK 1**, el primer nivel del examen oficial de chino.
- **Categorías:** las cinco de siempre (Saludos, Personas, Casa, Comida, Verbos), con 4 palabras por categoría.
- **Cada entrada:** caracteres simplificados, pinyin con tonos, significado en español de Chile, una frase corta, su pinyin y su traducción.
- **REVISAR** en todo lo dudoso, en especial:
  - cambios de tono al hablar, como `bù` → `bú`: se escribe el tono original;
  - palabras con más de una lectura.
- **Revisión:** como la pareja sabe poco chino, el documento le propone comparar cada tono con un diccionario (por ejemplo Pleco) antes de aprobar.
- **No entra en la app hasta que se apruebe.** Después pasa a `data/zh-deck.json`, con el botón «Añadir 20 palabras HSK 1» (o el número real).
- **Cuándo se entrega** *(mi decisión, igual que en italiano y alemán)*:
  - las tareas del mazo van al final, con una pausa para la revisión, y la rama espera esa aprobación;
  - mientras tanto, `zh.js` tiene `deck: null`, que la app ya admite: no muestra el botón del mazo y «Añadir palabra» pasa a ser la acción principal;
  - si la revisión no termina, la entrega puede cerrarse sin mazo.

## 7. Restricciones

- Las mismas del proyecto (CLAUDE.md): TDD, sin debilitar pruebas, `textContent`, accesible, sin conexión y commits pequeños en español.
- La prueba de frontera sigue en verde.
- `CACHE_VERSION` pasa a `v37`, y los archivos nuevos van a `PRECACHE_URLS`.

## 8. Lo que se deja al constructor

- Los nombres exactos de funciones y pruebas.
- Cómo se reparten las tareas.
- El aspecto de la pantalla del primer uso y del pinyin grande, siguiendo `DESIGN.md`.

## 9. Decisiones

**Las tomó el usuario**
- chino para su pareja: continental, simplificado, pinyin y `zh-CN`, con prioridad en leer y pronunciar;
- los dos saben un poco de chino;
- partir la entrega en 4a (esta) y 4b (los ejercicios del Quiz);
- en la 4a el Quiz chino tiene solo «Elegir»;
- el mazo se revisa con ayuda de un diccionario.

**Las propuse yo** (revísalas)
- no guardar las 60 palabras francesas si en el primer uso se elige otro idioma;
- el pinyin del ejemplo es obligatorio si hay ejemplo, como en el diseño principal;
- `zh-TW` como última opción de voz, marcada como no exacta; nunca cantonés;
- ocultar la casilla «Exigir acentos» en chino mientras no haya «Escribir» ni «Dictado»;
- la fila de Palabras muestra el pinyin;
- el mazo HSK 1 con el botón «Añadir 20 palabras HSK 1»;
- ampliar el contrato del idioma (`validateFields` con el ejemplo, `normalizeExample`);
- las columnas del CSV en el orden en que se exportan hoy;
- el mazo al final, detrás de la revisión, y `deck: null` mientras tanto.
