# Etapa 18, entrega 2: italiano y elección de idioma

Fecha: 29/11/2026 · Rama: `etapa-18-italiano` · Diseño principal (aprobado): `docs/superpowers/specs/2026-11-28-etapa-18-multilingue-design.md`. Este documento lo **complementa**: repite solo lo necesario y fija lo que la entrega 2 decide.

## 1. Para qué

- **El italiano es el idioma de prueba.** Nadie lo estudia por ahora, pero el usuario decidió implementarlo para comprobar que el núcleo de la entrega 1 admite un idioma nuevo.
- **La entrega también deja lista la elección de idioma** que van a necesitar el alemán (entrega 3) y el chino (entrega 4).
- **Cómo la usarán:** el usuario estudiará **un idioma por temporada**, no varios el mismo día, así que cambiar de idioma es algo raro. Lo importante es saber siempre en qué idioma se está, para no pensar que las palabras de otro idioma "desaparecieron".

## 2. Objetivos, no objetivos y anti-objetivos

**Objetivos**
- **Módulo `js/lang/it.js`** con las reglas del §5.4 del diseño principal, registrado en `js/lang/index.js`.
- **Elección de idioma con el enfoque A** (sección 4): un selector en Ajustes y una etiqueta pequeña en Aprende.
- **Palabras con campos por idioma:** los formularios y filtros se arman con lo que declara el módulo del idioma activo.
- **Progreso con una sección por idioma** para el estado de las palabras y los aciertos. La racha, el objetivo del día y el gráfico son comunes.
- **Pantallas de francés:** con otro idioma activo, Aprende (lecciones y frases), Construir, Leer y Conversar dicen "Por ahora, solo en francés" en vez de abrir una pantalla rota.
- **Voz por idioma:** `pickVoice(voices, voiceLang)` reemplaza a `pickFrenchVoice`, con la voz `it-IT` para italiano.
- **Lo que la entrega 1 dejó pendiente** (nota del §5.8 del diseño principal):
  - el quiz pasa a usar `language.checkAnswer`;
  - los `lang="fr"` pasan al idioma activo;
  - las etiquetas de la dirección se arman con el nombre del idioma;
  - vale lo mismo para la voz y para el texto "noVoice";
  - un mensaje fatal claro para un vocabulario JSON con `version > 3`;
  - una prueba de un CSV con columnas de dos idiomas.
- **Mazo piloto de italiano** (unas 20 palabras A1) en `docs/contenido/it-piloto.md`, para revisar. Entra en la app solo si el usuario lo aprueba.

**No objetivos**
- Alemán y chino.
- Lecciones, Leer, Conversar y consultas de palabras en italiano (capas 2 y 3).
- Cambiar cómo se guardan los datos: la decisión R4 sigue vigente, y el estudio se sigue guardando con `fr-es`/`es-fr`.
- Pedir el idioma la primera vez que se abre la app. Eso llega en la entrega 4.
- Cualquier contenido en italiano que el usuario no haya revisado.

**Anti-objetivos** (sería un fracaso aunque funcione)
- Que quien use solo francés note un cambio, más allá del nuevo bloque "Idioma que estudias" dentro de Ajustes.
- Perder o mezclar datos al cambiar de idioma.
- Quedar "atrapado" en un idioma sin una forma visible de volver.

## 3. Restricciones

Son las mismas del diseño principal (§3) y de `CLAUDE.md`:
- TDD;
- `textContent`;
- sin dependencias nuevas;
- botones táctiles de 44 px o más;
- funcionar sin conexión;
- subir la caché (v34 → v35) y sumar los archivos nuevos a `PRECACHE_URLS`;
- usar la skill frontend-design y `DESIGN.md` para la etiqueta y el selector.

Se agrega una regla: **cada pantalla nueva o cambiada se comprueba tocando desde Inicio a 360 px**, con la forma de volver visible y también solo con teclado.

## 4. Enfoques considerados (elegido por el usuario: A)

| | Cómo | Ventaja | Desventaja |
|---|---|---|---|
| **A. Selector en Ajustes y etiqueta en Aprende** | En Progreso → Datos y copia → Ajustes, un bloque "Idioma que estudias". En Aprende, junto al título, una etiqueta con el idioma ("Alemán ›") que lleva a ese bloque | Encaja con estudiar un idioma por temporada; con solo francés no cambia nada visible | Cambiar de idioma cuesta tres toques |
| B. Selector siempre visible arriba en Inicio y Practica | Botones `Francés · Alemán · Italiano` | Un solo toque | Ocupa espacio todos los días para algo raro; con 4 idiomas queda apretado a 360 px |
| C. Solo en Ajustes, sin etiqueta | Igual que A, pero sin la etiqueta | Lo más simple | Nada indica el idioma activo, y es fácil confundirse |

## 5. Diseño

### 5.1 Elección de idioma

- **Selector "Idioma que estudias":**
  - va en Progreso → Datos y copia → Ajustes, **siempre visible**, aunque solo haya francés. Es la forma de empezar otro idioma;
  - es un grupo de opciones (`fieldset` + `legend`) con un botón de opción por cada idioma del registro, con su nombre;
  - marca el idioma activo.
- **Al elegir otro idioma:**
  - se guarda con `langPrefs.save(code)` y **la app se recarga**, para que todas las pantallas se armen con el idioma nuevo. *Mi decisión:* recargar es lo más simple y seguro, y funciona sin conexión porque los archivos están en la caché;
  - después de recargar, la app abre en Aprende;
  - si no se pudo guardar, se muestra el aviso del almacenamiento que ya existe y no cambia nada.
- **Etiqueta del idioma activo en Aprende:**
  - va junto al título "Aprende" y muestra el nombre del idioma con una flecha ("Italiano ›");
  - es un enlace que lleva a Progreso, abre "Datos y copia" y pone el foco en el selector;
  - aparece solo cuando hay **más de un idioma en uso**. Un idioma está en uso si tiene palabras o si es el activo. Así:
    - con solo francés, no aparece, y la pantalla queda igual que hoy;
    - si eliges italiano y todavía no tiene palabras, sí aparece (francés tiene palabras e italiano es el activo), y nunca quedas atrapado.
  - Su aspecto se decide con frontend-design y `DESIGN.md`: texto más un elemento que no sea solo color, contraste de 4,5:1 o más y un área táctil de 44 px o más.
- **Cambiar de idioma nunca borra nada:** solo cambia qué palabras, tarjetas e historial se muestran.

### 5.2 Módulo italiano (`js/lang/it.js`)

Cumple el mismo contrato que `french`, con estas reglas (§5.4 del diseño principal):
- **Identidad:** `code: 'it'`, `name: 'Italiano'`, `htmlLang: 'it'`, `voiceLang: 'it-IT'` y collator `Intl.Collator('it', { sensitivity: 'base' })`.
- **Apóstrofos:** los curvos (’ ‘ ʼ) pasan a recto y se quitan los espacios a su lado (`l’ amico` queda `l'amico`).
- **Artículos:**
  - masculinos: `il, lo, i, gli, un, uno`;
  - femeninos: `la, le, una, un'`;
  - `l'` no indica el género;
  - con género, la palabra debe llevar artículo, y si el artículo indica un género tiene que coincidir con el elegido. Los textos de error siguen el estilo de los del francés, con la lista de artículos italianos.
- **`lemmaOf`, `duplicateKey` y `sortKey`:** iguales que en francés, pero con los artículos italianos.
- **`checkAnswer`:**
  - usa `normalizeAnswer` y `foldAccents` del núcleo;
  - un apóstrofo final puesto en lugar de un acento (`e'` por `è`, `perche'` por `perché`, `citta'` por `città`) cuenta como "error solo de acento";
  - **excepción:** `po'` (en `un po'`) es la forma correcta, y `pò` está mal y cuenta como error solo de acento;
  - pruebas obligatorias: `e'`/`è`, `perche'`/`perché`, `po'` correcto, `pò` frente a `po'`, mayúsculas, apóstrofo curvo y espacios.
- **CSV:** columnas `italiano, espanol, ejemplo_italiano, ejemplo_espanol, genero`.
- **Campos:** `gender`, que puede ser `m`, `f` o ninguno, igual que en francés.

### 5.3 El contrato crece un poco

Cada módulo de idioma agrega:
- **`formFields`:** la descripción de sus campos propios para el formulario y los filtros. Para francés e italiano es el género, con las opciones Masculino, Femenino y Sin género. Así el alemán podrá sumar "Neutro" y "Plural" sin tocar las pantallas.
- **`adjectiveFem`:** el adjetivo femenino del idioma ('francesa', 'italiana'), para textos como "Este dispositivo no tiene voz italiana."
- **`deck`:** el mazo inicial, `{ url, name }` o `null`. El francés lleva `{ url: 'data/a1-deck.json', name: '100 palabras A1' }`; el italiano, `null` hasta que se apruebe su mazo.

### 5.4 Pantallas

- **Palabras:**
  - las etiquetas dicen el idioma: "Italiano (con artículo si es sustantivo)" y "Ejemplo en italiano (opcional)";
  - los campos propios se dibujan desde `formFields`, y el filtro de género solo aparece si el idioma tiene género;
  - las entradas de texto llevan el `lang` del idioma;
  - el botón del mazo aparece solo si el idioma activo tiene `deck`.
  - Con francés, todo queda igual que hoy, incluido el texto de cada etiqueta.
- **Estudiar y Quiz:**
  - las etiquetas de la dirección son `` `${name} → español` `` y `` `Español → ${name en minúscula}` ``;
  - los botones del formulario de ajustes pasan a valer `to-es`/`from-es`. Lo que se guarda sigue igual (R4);
  - el `lang` del texto estudiado es el del idioma;
  - el quiz revisa con `language.checkAnswer`;
  - el dictado y el botón de escuchar usan `pickVoice(voices, language.voiceLang)`. Sin voz del idioma, el dictado se desactiva con "Este dispositivo no tiene voz ‹adjectiveFem›." y el botón de escuchar no aparece.
- **Aprende:**
  - con otro idioma activo, la acción del día usa solo sus palabras;
  - no aparecen las estaciones Frases ni Lección, ni el enlace a las lecciones; en su lugar va la nota "Las lecciones y las frases, por ahora, solo en francés.";
  - con francés activo, todo igual que hoy.
- **Practica:**
  - con otro idioma activo, las fichas Leer y Conversar muestran "Por ahora, solo en francés" y no llevan a esas pantallas (no son enlaces);
  - si alguien abre esas direcciones a mano, ve la misma nota con el enlace de vuelta.
- **Progreso:**
  - la racha, el objetivo y el gráfico de 14 días son comunes;
  - el estado de las palabras, las palabras dominadas y los aciertos del quiz se muestran **por idioma en uso**, con el nombre del idioma como subtítulo;
  - si solo hay un idioma en uso, no hay subtítulo y la pantalla queda igual que hoy;
  - el historial antiguo sin `lang` cuenta como francés.
- **Lo de francés que no cambia:** la ficha de consulta de palabras (desde Conversar y Leer) sigue guardando en francés, porque esas pantallas son solo francés.

### 5.4 bis Precisiones (tras la revisión del constructor)

- **Palabras nuevas por día, objetivo y racha:** ya lo decidió el diseño principal.
  - `newPerDay` se cuenta **por idioma**; la entrega 1 ya lo hace, porque la dirección de la tarjeta lleva el idioma. Al pasar a italiano hay un cupo nuevo.
  - La racha, el objetivo de Progreso y el gráfico cuentan **todos los idiomas**.
  - La acción del día de Aprende usa solo el idioma activo.
- **"Idioma en uso"** *(mi decisión)*: un idioma que tiene palabras, tarjetas o historial (la misma regla que `langsOf` de la copia de seguridad), más el idioma activo. Una sola función compartida sirve para la etiqueta, Progreso y Ajustes. Así un idioma cuyas palabras se borraron, pero que tiene historial, no desaparece de Progreso sin aviso.
- **"Exigir acentos"** *(mi decisión)*: para francés e italiano, la etiqueta sigue igual, porque en italiano también son acentos. Que la etiqueta dependa del idioma (mayúsculas y diéresis) queda para la entrega 3, que es la que la necesita.
- **Pantallas solo en francés** *(mi decisión)*: con otro idioma activo, **todas** las direcciones de francés muestran la misma nota "Por ahora, solo en francés." con su enlace de vuelta, generada por una sola función compartida.
  - Esas direcciones son: Construir, cada lección, el repaso de frases, Leer y Conversar.
  - Desde la interfaz no se llega a ellas, porque las estaciones y las fichas están ocultas o desactivadas. Escribir la dirección a mano tampoco lleva a una pantalla rota.
- **Aprende con el idioma activo vacío** *(mi decisión)*: si el idioma activo no tiene palabras, Aprende muestra "Todavía no tienes palabras en ‹nombre en minúscula›." y un botón "Ir a Palabras". Así nunca es un callejón sin salida.
- **El enlace de la etiqueta** queda para el constructor: cómo abrir "Datos y copia" y poner el foco en el selector, con la condición de que funcione tocando y con teclado.

### 5.5 Mazo piloto

1. Escribo `docs/contenido/it-piloto.md` con unas 20 palabras A1 muy frecuentes. Cada una lleva palabra con artículo, significado, ejemplo corto, traducción del ejemplo, categoría y género, y REVISAR en todo lo dudoso.
2. **El usuario lo revisa.** La implementación se detiene en ese punto y espera su respuesta.
3. Si lo aprueba, en la misma rama se crea `data/it-deck.json` (vocabulario JSON v3 con `lang: 'it'`), se suma a `PRECACHE_URLS` y el italiano pasa a tener `deck: { url: 'data/it-deck.json', name: '20 palabras A1' }`. Si no lo aprueba, el italiano queda sin mazo (`deck: null`) y se puede llenar a mano o con un CSV.

### 5.6 Pendientes de la entrega 1

- **`readImport`:** un vocabulario JSON con `version` mayor que 3, o que no sea un número, devuelve `'Este archivo es de una versión más nueva de la app. Actualízala y vuelve a intentarlo.'`.
- **Prueba nueva:** un CSV con las columnas `frances` e `italiano` va al idioma que aparece primero en el registro (francés), y las columnas del otro idioma quedan como ignoradas.

## 6. Estimación

Unas 1,5 sesiones de trabajo, más tu revisión del mazo piloto (unos 30 minutos). Son estimaciones gruesas.

## 7. Lo que se deja al constructor

- El aspecto exacto de la etiqueta y del selector, con frontend-design y `DESIGN.md`.
- Los nombres de funciones y archivos de prueba.
- Cómo se reparten las tareas.

## 8. Decisiones

**Las tomó el usuario**
- Un idioma por temporada.
- El enfoque A.
- La regla de cuándo se ve la etiqueta, que corrige la del diseño principal.

**Las tomé yo** (revísalas):
- recargar la app al cambiar de idioma y abrirla en Aprende;
- el selector siempre visible en Ajustes;
- `formFields`, `adjectiveFem` y `deck` en el contrato;
- las fichas de Leer y Conversar desactivadas con su nota;
- la regla de "idioma en uso" (palabras, tarjetas o historial, más el activo);
- mantener "Exigir acentos" en italiano;
- una sola nota compartida para todas las pantallas que son solo de francés;
- el estado vacío de Aprende;
- el texto para un JSON de una versión más nueva;
- el nombre "20 palabras A1" del mazo.
