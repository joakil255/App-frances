// Progreso › Datos y copia: guardar o restaurar la copia de seguridad completa.
// Restaurar reemplaza, tras confirmar, los idiomas que trae la copia; después la app se recarga para leer los datos nuevos.
import {
  buildBackup, backupFileName, readBackup, restoreBackup, restoreWarning, langsOf, BackupConflictError, BACKUP_ERRORS, MAX_BACKUP_BYTES,
} from '../lib/backup.js';
import { MESSAGES, storageMessage, fileTooLarge, FILE_UNREADABLE } from '../lib/messages.js';

const $ = (selector, root = document) => root.querySelector(selector);
const RESTORED_KEY = 'app-frances-restored';
const count = (n, one, many) => `${n.toLocaleString('es')} ${n === 1 ? one : many}`;
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
// «160 palabras, 98 tarjetas estudiadas, 1234 respuestas y 3 historias» (sin historias si no se conocen)
const contents = ({ words, cards, answers, texts }) => {
  const parts = [count(words, 'palabra', 'palabras'), count(cards, 'tarjeta estudiada', 'tarjetas estudiadas'), count(answers, 'respuesta', 'respuestas')];
  if (typeof texts === 'number') parts.push(count(texts, 'historia', 'historias'));
  return `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`;
};

function textEl(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

// languages: el registro de idiomas (js/lang)
export function initBackup({ wordStore, studyStore, textStore, buildStore, backend, languages, now = () => new Date() }) {
  const notice = $('#data-notice');
  const status = $('#data-status');
  const fileInput = $('#backup-file');
  const restoreButton = $('#backup-restore');
  const dialog = $('#restore-confirm');
  const confirmButton = $('[data-action="confirm"]', dialog);
  let pending = null; // copia leída y validada, esperando confirmación

  function showNotice({ title, text }) {
    notice.replaceChildren(textEl('strong', title), ...(text ? [textEl('span', ` ${text}`)] : []));
    notice.hidden = false;
  }
  function clearMessages() {
    notice.hidden = true;
    notice.replaceChildren();
    status.textContent = '';
  }
  const current = () => {
    const { cards, history, settings } = studyStore.getState();
    return { words: wordStore.getWords(), texts: textStore.getTexts(), build: buildStore.getState(), study: { cards, history, settings } };
  };

  // --- Guardar copia ---
  $('#backup-save').addEventListener('click', () => {
    clearMessages();
    const { words, study, texts, build } = current();
    const text = buildBackup({ words, study, texts, build, now: now() });
    // Solo se descarga una copia que se pueda restaurar
    if (readBackup(text, languages).fatal) {
      showNotice(MESSAGES.backupUnverified);
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = backupFileName(now());
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `Se guardó la copia con ${count(words.length, 'palabra', 'palabras')} `
      + `y ${count(study.history.length, 'respuesta', 'respuestas')}.`;
  });

  // --- Restaurar copia ---
  restoreButton.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = ''; // permite volver a elegir el mismo archivo
    if (!file) return;
    clearMessages();
    if (file.size > MAX_BACKUP_BYTES) {
      showNotice(fileTooLarge(10));
      return;
    }
    let text;
    try {
      text = await file.text();
    } catch {
      showNotice({ title: MESSAGES.restoreFailed.title, text: FILE_UNREADABLE });
      return;
    }
    const read = readBackup(text, languages);
    if (read.fatal) {
      showNotice({ title: MESSAGES.restoreFailed.title, text: read.fatal });
      return;
    }
    pending = read.backup;
    const { words, study, texts } = current();
    const mine = { words: words.length, cards: Object.keys(study.cards).length, answers: study.history.length, texts: read.backup.texts && texts.length };
    // Idiomas guardados que la copia no trae: no se tocan
    const keptLangs = langsOf({ words, study }).filter((code) => !read.backup.langs.includes(code));
    $('#restore-title').textContent = `¿Restaurar la copia del ${dayOf(read.summary.createdAt)}?`;
    $('.restore-text', dialog).textContent = `La copia tiene ${contents(read.summary)}.\n`
      + `Tus datos actuales: ${contents(mine)}. ${restoreWarning({ ...read.backup, keptLangs, languages })}`;
    confirmButton.disabled = false;
    dialog.showModal();
  });

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="close"]')) dialog.close();
  });
  dialog.addEventListener('close', () => {
    pending = null;
    restoreButton.focus();
  });

  confirmButton.addEventListener('click', () => {
    if (!pending || confirmButton.disabled) return;
    confirmButton.disabled = true; // un doble toque no restaura dos veces
    const { createdAt } = pending;
    try {
      restoreBackup(backend, pending, languages);
    } catch (error) {
      dialog.close();
      // Una palabra de la copia choca con una de otro idioma: no se escribió nada
      showNotice(error instanceof BackupConflictError
        ? { title: MESSAGES.restoreFailed.title, text: BACKUP_ERRORS.idClash } : storageMessage(error));
      return;
    }
    try {
      sessionStorage.setItem(RESTORED_KEY, createdAt);
    } catch {
      // sin sessionStorage solo se pierde el aviso de «restaurada»
    }
    location.hash = '#/progreso';
    location.reload();
  });

  // Aviso tras la recarga de una restauración
  try {
    const restored = sessionStorage.getItem(RESTORED_KEY);
    if (restored) {
      sessionStorage.removeItem(RESTORED_KEY);
      $('#data-fold').open = true;
      status.textContent = `Se restauró la copia del ${dayOf(restored)}.`;
    }
  } catch {
    // sin sessionStorage no hay aviso
  }

  return {};
}
