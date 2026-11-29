// Idiomas «en uso»: los que tienen palabras, tarjetas o historial, más el idioma activo.
import { langsOf } from './backup.js';

// codes da el orden del resultado (el del registro de idiomas)
export function languagesInUse({ words, study, active, codes }) {
  const used = new Set(langsOf({ words, study }));
  used.add(active);
  return codes.filter((code) => used.has(code));
}
