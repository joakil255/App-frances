// Progreso › Datos y copia › Ajustes: «Idioma que estudias», y la etiqueta del idioma junto al título de Aprende.
// Cambiar de idioma guarda la elección y recarga la app en Aprende; nunca borra datos.
import { StorageError } from '../lib/storage.js';
import { storageMessage } from '../lib/messages.js';

// La etiqueta solo aparece si hay más de un idioma en uso (con solo francés, Aprende queda igual)
export const showsLanguageTag = (inUse) => inUse.length > 1;

export const languageTagLabel = (name) => `Idioma: ${name}. Cambiar idioma`;

// Guarda el idioma y, si se pudo, abre Aprende y recarga. Devuelve el StorageError si no se pudo guardar.
export function switchLanguage({ code, langPrefs, go, reload }) {
  try {
    langPrefs.save(code);
  } catch (error) {
    if (!(error instanceof StorageError)) throw error;
    return error;
  }
  go('#/aprende');
  reload();
  return null;
}

function textEl(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

// languages: lista de idiomas (LANGUAGES); active: código del idioma activo; inUse: códigos en uso
export function initLanguagePicker({ root = document, languages, active, inUse, langPrefs, reload = () => location.reload(), notify }) {
  const options = root.querySelector('#lang-options');
  const notice = root.querySelector('#lang-notice');
  const showNotice = notify ?? (({ title, text }) => {
    notice.replaceChildren(textEl('strong', title), textEl('span', ` ${text}`));
    notice.hidden = false;
  });

  // Un botón de opción con su etiqueta por idioma, con el activo marcado
  const radios = languages.map((language) => {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'study-lang';
    input.value = language.code;
    input.id = `lang-option-${language.code}`;
    input.checked = language.code === active;
    const label = textEl('label', language.name);
    label.htmlFor = input.id;
    options.append(input, label);
    return input;
  });
  const activeRadio = radios.find((radio) => radio.value === active);

  options.addEventListener('change', (event) => {
    const error = switchLanguage({
      code: event.target.value,
      langPrefs,
      go: (hash) => { location.hash = hash; },
      reload,
    });
    if (!error) return;
    // No se pudo guardar: se avisa y vuelve a quedar marcado el idioma de antes
    showNotice(storageMessage(error));
    activeRadio.checked = true;
    if (options.contains(document.activeElement)) activeRadio.focus(); // el foco sigue a la opción marcada
  });

  // Etiqueta de Aprende: lleva a Progreso, abre «Datos y copia» y enfoca el idioma activo
  const tag = root.querySelector('#learn-lang');
  if (!showsLanguageTag(inUse)) return;
  const { name } = languages.find((language) => language.code === active);
  root.querySelector('#learn-lang-name').textContent = name;
  tag.setAttribute('aria-label', languageTagLabel(name));
  tag.hidden = false;
  tag.addEventListener('click', (event) => {
    event.preventDefault();
    root.querySelector('#data-fold').open = true;
    const target = tag.getAttribute('href');
    if (location.hash === target) {
      activeRadio.focus();
      return;
    }
    // app.js mueve el foco al título al cambiar de pantalla; este oyente va después y lo pasa al selector
    window.addEventListener('hashchange', () => activeRadio.focus(), { once: true });
    location.hash = target;
  });
}
