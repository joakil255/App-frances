// Primer uso: un teléfono sin datos elige qué idioma estudia. Nada se guarda hasta pulsar «Empezar».
import { switchLanguage } from './language-picker.js';
import { storageMessage } from '../lib/messages.js';

function textEl(doc, tag, text) {
  const node = doc.createElement(tag);
  node.textContent = text;
  return node;
}

export function initFirstUse({ root = document, doc = document, languages, langPrefs, go, reload }) {
  const options = root.querySelector('#first-use-options');
  const start = root.querySelector('#first-use-start');
  const notice = root.querySelector('#first-use-notice');
  let selected = 'fr';

  for (const language of languages) {
    const input = doc.createElement('input');
    input.type = 'radio';
    input.name = 'first-use-lang';
    input.value = language.code;
    input.id = `first-use-option-${language.code}`;
    input.checked = language.code === selected;
    const label = textEl(doc, 'label', language.name);
    label.htmlFor = input.id;
    options.append(input, label);
  }
  options.addEventListener('change', (event) => { selected = event.target.value; });

  start.addEventListener('click', () => {
    const error = switchLanguage({ code: selected, langPrefs, go, reload });
    if (!error) return;
    const { title, text } = storageMessage(error);
    notice.replaceChildren(textEl(doc, 'strong', title), textEl(doc, 'span', ` ${text}`));
    notice.hidden = false;
    notice.focus();
  });

  root.querySelector('#first-use-title').focus();
}
