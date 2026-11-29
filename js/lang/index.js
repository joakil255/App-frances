// Registro de idiomas de la app
import { french } from './fr.js';
import { italian } from './it.js';

export const LANGUAGES = [french, italian];

export function getLanguage(code) {
  return LANGUAGES.find((language) => language.code === code) ?? null;
}

export const languageRegistry = { get: getLanguage, codes: () => LANGUAGES.map((l) => l.code) };
