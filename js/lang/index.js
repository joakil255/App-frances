// Registro de idiomas de la app
import { french } from './fr.js';
import { italian } from './it.js';
import { german } from './de.js';

export const LANGUAGES = [french, italian, german];

export function getLanguage(code) {
  return LANGUAGES.find((language) => language.code === code) ?? null;
}

export const languageRegistry = { get: getLanguage, codes: () => LANGUAGES.map((l) => l.code) };
